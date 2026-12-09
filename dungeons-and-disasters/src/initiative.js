import OBR from '@owlbear-rodeo/sdk';
import { PROFILE } from './character.js';

const ENTRY = 'com.partycompass/initiative-entry';
const ENCOUNTER = 'com.partycompass/encounter';
const encounterId = room => room[ENCOUNTER]?.id ?? 'initial';

export function initiativeOrder(players, room) {
  return players.flatMap(player => {
    const entry = player.metadata?.[ENTRY];
    if (entry?.encounter !== encounterId(room) || typeof entry.name !== 'string' ||
        !Number.isInteger(entry.roll) || entry.roll < 1 || entry.roll > 20 ||
        !Number.isInteger(entry.dex) || Math.abs(entry.dex) > 20) return [];
    return [{ ...entry, id: player.id, total: entry.roll + entry.dex }];
  }).sort((a, b) => b.total - a.total || b.dex - a.dex ||
    a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export function makeRoll(name, dex) {
  if (!Number.isInteger(dex)) throw new Error('Save a Dexterity modifier in Character Sheet before rolling initiative.');
  return { name, dex, roll: 1 + Math.floor(Math.random() * 20) };
}

export async function rollInitiative() {
  const [metadata, room] = await Promise.all([OBR.player.getMetadata(), OBR.room.getMetadata()]);
  const character = metadata[PROFILE];
  if (!character?.name) throw new Error('Check in your character before rolling initiative.');
  const encounter = encounterId(room);
  if (metadata[ENTRY]?.encounter === encounter) throw new Error('You already rolled for this encounter.');
  await OBR.player.setMetadata({ [ENTRY]: { ...makeRoll(character.name, character.initiative ?? character.dex), encounter } });
}

export async function resetInitiative() {
  if (await OBR.player.getRole() !== 'GM') throw new Error('Only the DM can reset initiative.');
  await OBR.room.setMetadata({ [ENCOUNTER]: { id: crypto.randomUUID() } });
}
