import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { scoutArt, scoutTurn } from '../src/scout-art.js';

// Warm canvas, cool slate, and faded brick share the same cloth and light.
const palettes = {
  field: { sun: '#d4b381', body: '#9e784f', shadow: '#69513e', edge: '#392e2a', hem: '#4b4b43', accent: '#d58745' },
  frost: { sun: '#adc3c6', body: '#608288', shadow: '#415b69', edge: '#2f3943', hem: '#3c4a52', accent: '#dfa35e' },
  ember: { sun: '#d9a288', body: '#a06151', shadow: '#704840', edge: '#472f31', hem: '#4d3a3b', accent: '#dba262' },
  dusk: { sun: '#bfabd1', body: '#806b9b', shadow: '#534464', edge: '#3c3049', hem: '#4d415f', accent: '#e1a5ed' },
};
const outfitPalettes = {
  pitch: ['#bc8b58', '#73473b', '#392b2d', '#ffb85a'],
  crawler: ['#b0ad83', '#686b52', '#373d34', '#e8ca75'],
  vortex: ['#82ada8', '#37666c', '#253f4e', '#77e3cc'],
  hail: ['#c6dce3', '#647e9e', '#384e72', '#dbf4ff'],
  beam: ['#d9bc76', '#77613d', '#484451', '#ffe185'],
  lance: ['#b694a8', '#73526b', '#40334b', '#f1c5dc'],
  drone: ['#e0a873', '#9d633e', '#4f423c', '#ffe089'],
  drop: ['#a7b398', '#5e735a', '#3d4e48', '#edcfa1'],
  shear: ['#9cb6ad', '#546b6b', '#3b4554', '#9be6d4'],
  arc: ['#9c9dca', '#555b8b', '#36344d', '#aebeff'],
};
for (const [id, [sun, body, shadow, accent]] of Object.entries(outfitPalettes)) {
  palettes[id] = { sun, body, shadow, edge: '#302a33', hem: shadow, accent, 'helmet-display': 'inline' };
}
const requested = process.argv.slice(2);
const artwork = await readFile(new URL('./scout-rear.svg', import.meta.url), 'utf8');
const art = new URL('../public/art/', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome', headless: true });

try {
  const page = await browser.newPage();
  const turns = Array.from({ length: scoutArt.steps + 1 }, (_, pose) => scoutTurn(pose));
  for (const [skin, colors] of Object.entries(palettes)) {
    if (requested.length && !requested.includes(skin)) continue;
    const declarations = Object.entries(colors).map(([name, value]) => `--${name}:${value}`).join(';');
    const svg = artwork.replace('/* palette */', `svg{${declarations}}`);
    const dataUrl = await page.evaluate(async ({ svg, turns, art }) => {
      const { frameSize, columns, pivot } = art;
      const source = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const serializer = new XMLSerializer();
      const canvas = document.createElement('canvas');
      canvas.width = frameSize * columns;
      canvas.height = frameSize * Math.ceil(turns.length / columns);
      const context = canvas.getContext('2d');
      context.imageSmoothingQuality = 'high';

      for (const [index, turn] of turns.entries()) {
        const c = Math.cos(turn);
        const s = Math.sin(turn);
        const wrist = (x, y) => {
          const dx = x - pivot.x;
          const dy = y - pivot.y;
          return `${pivot.x + dx * c - dy * s} ${pivot.y + dx * s + dy * c}`;
        };
        const support = `M37 47 Q37 40 ${wrist(55, 35)}`;
        const trigger = `M78 55 Q81 51 ${wrist(73, 41)}`;
        source.querySelector('#aiming').setAttribute('transform', `rotate(${turn * 180 / Math.PI} ${pivot.x} ${pivot.y})`);
        for (const [id, path] of [['support', support], ['trigger', trigger]]) {
          source.querySelector(`#${id}-sleeve`).setAttribute('d', path);
          source.querySelector(`#${id}-fabric`).setAttribute('d', path);
        }
        const url = URL.createObjectURL(new Blob([serializer.serializeToString(source)], { type: 'image/svg+xml' }));
        try {
          const image = new Image();
          image.src = url;
          await image.decode();
          const x = (index % columns) * frameSize;
          const y = Math.floor(index / columns) * frameSize;
          context.drawImage(image, x, y, frameSize, frameSize);
        } finally {
          URL.revokeObjectURL(url);
        }
      }
      return canvas.toDataURL('image/webp', .96);
    }, { svg, turns, art: scoutArt });
    await writeFile(new URL(`scout-battle-${skin}.webp`, art), Buffer.from(dataUrl.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
}
