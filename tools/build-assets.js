#!/usr/bin/env node
/*
 * Turns the full-size art in the image folders into web-sized WebP files for the game.
 *
 *   node tools/build-assets.js
 *
 * data/art-map.json says which image belongs to which card. Needs ImageMagick (`convert`).
 * Writes game/assets/<section>/<id>.webp and game/assets/manifest.json. Skips files that are
 * already newer than their source, so re-running after adding art is quick.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const map = JSON.parse(fs.readFileSync(path.join(root, 'data', 'art-map.json'), 'utf8'));
const out = path.join(root, 'game', 'assets');

// Longest edge in pixels for each section: big enough for a 2x screen at the size the game shows it.
const WIDTH = { fighters: 560, gear: 400, sal: 400, events: 1400, boards: 1600, backs: 400, frame: 560, action: 1600 };

const manifest = {};
let made = 0, kept = 0;
for (const [section, items] of Object.entries(map)) {
  fs.mkdirSync(path.join(out, section), { recursive: true });
  manifest[section] = {};
  for (const [id, src] of Object.entries(items)) {
    const from = path.join(root, src);
    const rel = `assets/${section}/${id}.webp`;
    const to = path.join(root, 'game', rel);
    manifest[section][id] = rel;
    if (fs.existsSync(to) && fs.statSync(to).mtimeMs > fs.statSync(from).mtimeMs) { kept++; continue; }
    const w = WIDTH[section];
    execFileSync('convert', [from, '-auto-orient', '-strip', '-resize', `${w}x${w}>`, '-quality', '78', to]);
    made++;
  }
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
console.log(`build-assets: ${made} converted, ${kept} up to date`);
