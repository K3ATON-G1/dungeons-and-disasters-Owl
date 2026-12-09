# Dungeons & Disasters for Owlbear Rodeo

This extension runs inside an Owlbear room under the current Owlbear identity. It
offers a personal entrance animation through the Play entrance button in the
action panel. It plays inside a small window. The helmet finishes the entrance
and closes the window.
Skip intro, Escape and the browser's reduced-motion setting are supported.

## Install

1. Host the contents of `dist/` on an HTTPS static host. Keep `manifest.json`,
   `index.html`, the icon, `assets/`, and `pdf-fonts/` together.
2. In Owlbear Rodeo's Extensions manager, use the installer to add the public URL
   ending in `/manifest.json`.
3. Enable Dungeons & Disasters in the room, then open the room with a scene.
   Disable the older Party Compass extension in that room if it's installed.

[Owlbear extension installation guide](https://docs.owlbear.rodeo/extensions/tutorial-hello-world/install-your-extension/)

## Build or preview

Run `npm ci` and `npm run build` from this project folder. The included
`dist/` is already built. Run `npm run dev` to preview with sample data outside
Owlbear. The preview board is a sample illustration. An installed extension
reveals the room's actual scene.

## Extension tools

- Import a character sheet PDF, review detected fields, add a portrait, and
  set HP, temporary HP, armor class, Dexterity and action counters.
- Share the character summary in the party HUD. Original PDFs and private notes
  are kept in the browser that saved them.
- Roll and share initiative, wave, and send targeted messages with optional DM
  exclusion.
- Play a weapon or spell animation from a selected, visible scene token.
- As DM, select an existing character or mount token and edit its combat record.
  The standalone preview includes three example combatants.
- Use Owlbear for accounts, invitations, maps, scenes, fog, measurement, token
  movement, permissions and the native asset manager.

The extension uses the Party Compass metadata keys for compatibility with
existing Party Compass data at the same hosted origin. Dungeon Table's separate
server saves are not imported. A DM can request a checked-in player's original
PDF while that player is connected. The PDF is sent in encrypted chunks on
request. The extension does not import live D&D Beyond data.
