/**
 * The app installs as an app of its own: the bundler refuses it otherwise.
 * This asks the bundler itself, on the source tree (index.html and public/,
 * as the build ships them), so it passes exactly what `npm run bundle` will
 * — no rule of its own. And icons `npm run icons` drew must be drawn from
 * the current icon.svg and colours; icons the author made some other way
 * carry no stamp and are judged on what the bundler checks alone.
 */

// @vitest-environment node

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PWA_ICONS, checkSourceInstallable } from '@khimo/bli-app-bundle';

import { renderedFrom, sourceStamp } from '../scripts/icons.mjs';

const app = path.resolve(import.meta.dirname, '..');
const config = JSON.parse(readFileSync(path.join(app, 'blapp.config.json'), 'utf8'));
const readme = existsSync(path.join(app, 'README.md')) ? readFileSync(path.join(app, 'README.md'), 'utf8') : undefined;

describe('installable as an app', () => {
  it('the bundler would accept it (missing or wrong icons: run npm run icons)', () => {
    const { root: _root, out: _out, ...manifest } = config;
    expect(checkSourceInstallable({ root: app, manifest, readme }).errors).toEqual([]);
  });

  for (const rel of Object.values(PWA_ICONS)) {
    it(`public/${rel}, if npm run icons drew it, is drawn from the current icon.svg and colours`, () => {
      const file = path.join(app, 'public', rel);
      if (!existsSync(file)) return; // the bundler's check above says whether it is needed
      const stamp = renderedFrom(readFileSync(file));
      if (stamp === undefined) return; // the author's own icon
      expect(stamp, 'icon.svg or pwa.background_color changed: run npm run icons').toBe(sourceStamp(app));
    });
  }
});
