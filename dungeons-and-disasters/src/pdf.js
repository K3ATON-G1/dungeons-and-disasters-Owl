import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;
const fonts = new URL('./pdf-fonts/', location.href).href;

export async function openPdf(file) {
  const loading = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    standardFontDataUrl: fonts,
    isEvalSupported: false,
    enableXfa: false
  });
  try { return await loading.promise; }
  catch {
    await loading.destroy();
    throw new Error('Could not open this PDF. Choose an unlocked character sheet PDF.');
  }
}

function normalize(key) {
  return key.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function sheetNumber(value, min = 0, max = 999999) {
  if (!/^[+-]?\d+$/.test(String(value ?? '').trim())) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number >= min && number <= max ? number : null;
}

export async function readSheet(file) {
  if (!file || !/\.pdf$/i.test(file.name)) throw new Error('Choose a character sheet PDF.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Choose a PDF under 20 MB.');
  const pdf = await openPdf(file);
  try {
    const first = await pdf.getPage(1);
    const fields = new Map();
    for (const [key, values] of Object.entries(await pdf.getFieldObjects() ?? {})) {
      const field = values.find(value => String(value.value ?? '').trim());
      if (field) fields.set(normalize(key), String(field.value).trim());
    }
    for (const widget of await first.getAnnotations()) {
      if (typeof widget.fieldName === 'string' && String(widget.fieldValue ?? '').trim()) {
        fields.set(normalize(widget.fieldName), String(widget.fieldValue).trim());
      }
    }
    const find = (...keys) => keys.map(key => fields.get(key)).find(Boolean);
    const name = find('charactername', 'charname');
    const ac = sheetNumber(find('ac', 'armorclass'));
    const current = sheetNumber(find('currenthp', 'hpcurrent', 'currenthitpoints', 'hp'));
    const max = sheetNumber(find('maxhp', 'hpmax', 'maxhitpoints'), 1);
    const dexScore = sheetNumber(find('dex', 'dexterity'), 1, 40);
    const dex = sheetNumber(find('dexmod', 'dexteritymodifier', 'dexmodifier'), -20, 20) ??
      (dexScore === null ? null : Math.floor((dexScore - 10) / 2));
    const initiative = sheetNumber(find('initiative','initiativemodifier','initiativebonus','init'), -20, 20);
    const actions = sheetNumber(find('actions','actioncount','actionsperturn','maxactions'),0,99);
    const bonus = sheetNumber(find('bonusactions','bonusactioncount','bonusactionsperturn','maxbonusactions'),0,99);
    const tempHp = sheetNumber(find('temphp','hptemp','temporaryhitpoints'));
    return { initiative, actions, bonus, tempHp, name: name?.slice(0, 64) ?? '', ac, hp: current ?? max, max, dex, currentMissing: current === null };
  } finally { await pdf.destroy(); }
}
