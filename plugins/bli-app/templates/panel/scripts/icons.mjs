#!/usr/bin/env node
/**
 * Render the icons an installed app shows, from one drawing: `icon.svg`.
 *
 *   npm run icons
 *
 * `icon.svg` is the ARTWORK — the glyph alone, on a transparent background,
 * drawn on a square canvas. This script puts it on a plate of the app's
 * `pwa.background_color` (blapp.config.json), the colour the splash screen
 * shows too, and writes the four PNGs the bundler requires into
 * `public/icons/`, which the build copies:
 *
 *   icon-192.png, icon-512.png   rounded plate, artwork at 62%   (every browser)
 *   icon-maskable-512.png        full-bleed plate, artwork at 50% (Android crops it
 *                                to a circle or a squircle: keep the artwork
 *                                inside the central 80% circle — the safe zone)
 *   apple-touch-icon.png  180    full-bleed, opaque, artwork at 62% (iOS rounds it)
 *
 * Rendered by Chromium — Playwright's, already here for /bli-app:verify — because
 * a browser draws an SVG exactly as a browser will, and the bundler then
 * needs no image library at all. Offline: the drawing goes in as a data: URL.
 *
 * Each PNG carries a stamp of what it was rendered from (icon.svg and the
 * colour), so the tests can tell when they are stale. Commit public/icons/.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = 'bli-icon-source';

const ICONS = [
  { file: 'icon-192.png', size: 192, art: 0.62, plate: 'rounded' },
  { file: 'icon-512.png', size: 512, art: 0.62, plate: 'rounded' },
  { file: 'icon-maskable-512.png', size: 512, art: 0.5, plate: 'full' },
  { file: 'apple-touch-icon.png', size: 180, art: 0.62, plate: 'full' },
];

function plateColour(app) {
  const config = JSON.parse(readFileSync(path.join(app, 'blapp.config.json'), 'utf8'));
  return config.pwa?.background_color ?? '#ffffff';
}

/** What the icons are rendered from: the drawing, the colour and the layout. */
export function sourceStamp(app) {
  const svg = readFileSync(path.join(app, 'icon.svg'));
  return createHash('sha256').update(svg).update(plateColour(app)).update(JSON.stringify(ICONS)).digest('hex').slice(0, 16);
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buffer) => {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** The PNG with a tEXt chunk `bli-icon-source=<stamp>` before IEND. */
function stamped(png, stamp) {
  const body = Buffer.concat([Buffer.from('tEXt'), Buffer.from(`${KEY}\0${stamp}`, 'latin1')]);
  const chunk = Buffer.alloc(body.length + 8);
  chunk.writeUInt32BE(body.length - 4, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), body.length + 4);
  const iend = png.length - 12;
  return Buffer.concat([png.subarray(0, iend), chunk, png.subarray(iend)]);
}

/** The stamp a PNG was rendered from, or undefined. */
export function renderedFrom(png) {
  for (let at = 8; at + 8 <= png.length;) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    if (type === 'tEXt') {
      const [key, value] = png.toString('latin1', at + 8, at + 8 + length).split('\0');
      if (key === KEY) return value;
    }
    at += length + 12;
  }
  return undefined;
}

function page(svg, { size, art, plate }, colour) {
  const radius = plate === 'rounded' ? Math.round(size * 0.22) : 0;
  const side = Math.round(size * art);
  const src = `data:image/svg+xml;base64,${svg.toString('base64')}`;
  return `<!doctype html><html><head><style>
    html, body { margin: 0; width: ${size}px; height: ${size}px; background: transparent; overflow: hidden; }
    .plate { width: ${size}px; height: ${size}px; border-radius: ${radius}px; background: ${colour};
             display: flex; align-items: center; justify-content: center; }
    img { width: ${side}px; height: ${side}px; display: block; }
  </style></head><body><div class="plate"><img src="${src}" alt="" onerror="this.dataset.state = 'error'"></div></body></html>`;
}

/**
 * Wait until the drawing has loaded, or failed to: a drawing the browser
 * cannot decode never loads, and a wait for it alone runs into Playwright's
 * 30-second timeout, which names neither the file nor the reason.
 */
export async function untilDecoded(tab, svgPath) {
  const settled = await tab.waitForFunction(() => {
    const img = document.querySelector('img');
    if (img === null) return false;
    if (img.dataset.state === 'error') return 'error';
    return img.complete && img.naturalWidth > 0 ? 'loaded' : false;
  });
  if ((await settled.jsonValue()) === 'error') {
    throw new Error(`${svgPath} is not a valid SVG: the browser cannot decode it, so there is nothing to draw. `
      + 'Open it in a browser to see the error; it must be well-formed XML whose root is <svg xmlns="http://www.w3.org/2000/svg" viewBox="…">.');
  }
}

export async function renderIcons(app) {
  const svgPath = path.join(app, 'icon.svg');
  if (!existsSync(svgPath)) throw new Error(`no icon.svg in ${app}: draw the app's artwork there (square, transparent background)`);
  const svg = readFileSync(svgPath);
  const colour = plateColour(app);
  const stamp = sourceStamp(app);
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const out = path.join(app, 'public', 'icons');
    mkdirSync(out, { recursive: true });
    for (const icon of ICONS) {
      const tab = await browser.newPage({ viewport: { width: icon.size, height: icon.size }, deviceScaleFactor: 1 });
      await tab.setContent(page(svg, icon, colour));
      await untilDecoded(tab, svgPath);
      const png = await tab.screenshot({ omitBackground: icon.plate === 'rounded', type: 'png' });
      writeFileSync(path.join(out, icon.file), stamped(png, stamp));
      await tab.close();
      console.log(`icons: public/icons/${icon.file} ${icon.size}×${icon.size}`);
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  renderIcons(path.resolve(process.argv[2] ?? '.')).catch((error) => {
    console.error(`icons: ${error.message}`);
    process.exit(1);
  });
}
