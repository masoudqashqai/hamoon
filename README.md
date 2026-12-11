# HAMOON | هامون

[Play HAMOON](https://masoudqashqai.github.io/hamoon/)

Hamoon wakes at the edge of a salt flat with a chipped mask and empty hands. A salt-worn shamshir lies at the foot of the mountain stairs. Beneath the mountain, two passages lead from a dry cistern to the keys of a sealed door. Learn what the stone remembers before you face دودزاد.

HAMOON is a single-player survival action RPG for desktop browsers, rendered with Canvas 2D and built with Vite. Dialogue is in Persian. The title menu and controls are in English.

Version 1.4.0 gives Hamoon eight separately painted facings. Each has eight full-body running frames and twelve standing and action poses. His ochre clay mask bears a lotus at the brow and a fracture on his left cheek. Footprints follow the boots in the contact frames.

Speak to the blind elder, then walk into the mountain fissure to enter. Press W beside the shamshir to pick it up. At the cistern, the copper key opens the kiln shaft and the pale stone key opens the qanat stairs. Both passages work in either direction.

## Play on Windows

Install Node.js 24 and open PowerShell in the project folder.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open the localhost address Vite prints. These commands build and serve the production bundle locally.

```powershell
npm.cmd run build
npm.cmd run preview
```

## Keyboard

| Key | Action |
| --- | --- |
| Arrows | Move and aim. Hamoon keeps facing the last direction. |
| D / E | Strike / cycle weapons |
| A / Q | Cast / cycle learned spells |
| W | Talk, read, collect, open, or advance dialogue |
| S | Drink the selected flask |
| Space | Dodge |
| I | Inventory and flask quick slot |
| J | Open or close Hamoon's journal. Use the left and right arrows to browse entries. |
| Esc | Pause or close a menu |
| Arrows / Enter | Navigate / confirm menu items |

Controls use physical key positions and work with a Persian keyboard layout. Continue loads the last milestone in the same browser. Spell and key pickups persist through death. After dying, press Enter to return to the cistern. Audio begins after a key press or click. Mute and volume are under Audio in the title or pause menu.

The journal keeps the Persian dialogue and inscriptions you have seen, including discoveries from the salt flat. You can also open it from the pause menu or the ending screen. Older saves recover entries that can be identified from story milestones.

## Build and credits

The Pages workflow builds `dist` from `main`. Relative Vite asset paths support project subdirectories. Game art, dialogue, maps, music, and sound effects were created for HAMOON. The Persian ney voice is an original Web Audio synthesis and performance. It combines filtered breath, reed-like resonance, and pitch bends. Runtime audio is generated locally.

Persian typography uses locally bundled Vazirmatn by the Vazirmatn Project Authors, under the SIL Open Font License 1.1. [Vazirmatn project](https://github.com/rastikerdar/vazirmatn) · [Bundled license](public/licenses/vazirmatn-OFL.txt)

Title typography uses Cinzel under the SIL Open Font License 1.1. [Bundled license](public/licenses/cinzel-OFL.txt)
