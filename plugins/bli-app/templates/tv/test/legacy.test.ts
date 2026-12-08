/**
 * What Chrome 68 (LG webOS 5) lacks at runtime, for code the app did not
 * write, and the order the entries load it in.
 *
 * The SDK's polyfills (`@khimo/bli-app/polyfills`) give Solid's
 * runtime, and everything after it, globalThis, queueMicrotask,
 * Array.prototype.flat and Promise.allSettled — the last also for Vite's
 * preload helper, which a lazy import() (LiveCamera's hls.js) brings into the
 * build. src/tv/legacy.ts is for what the app's own libraries name beyond
 * them, so it starts empty. Each is only of use if it runs before what needs
 * it: so the order of the entries' imports is checked here, and each shim by
 * removing the real one, loading the module, and using what it put back.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const realAllSettled = Promise.allSettled;

afterEach(() => {
  Promise.allSettled = realAllSettled;
});

const read = (rel: string): string => readFileSync(path.resolve(import.meta.dirname, '..', rel), 'utf8');
/** Source text without its comments: the entry's own comment names every step, in order, as prose. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$|\s\/\/.*$/gm, '');
/** What a module imports, in order. */
const imports = (text: string): string[] => [...code(text).matchAll(/^import\s+(?:[^'"]*\s+from\s+)?'([^']+)'/gm)].map((m) => m[1]!);

describe('the entries load the polyfills first', () => {
  // A .ts entry, with no JSX: Solid's compiler hoists its @solidjs/web
  // imports above a .tsx module's own, and Solid's development build reads
  // `globalThis` as it is evaluated. Imports run in order, all before the
  // module's own lines.
  for (const [entry, view, page] of [['src/entry.ts', './main.jsx', 'index.html'], ['src/demoEntry.ts', './demo.jsx', 'demo.html']] as const) {
    it(`${entry}: the SDK's polyfills, then legacy.ts, then the view; the profile and start() after them all`, () => {
      const ENTRY = read(entry);
      const order = imports(ENTRY);
      expect(order[0]).toBe('@khimo/bli-app/polyfills');
      expect(order[1]).toBe('./tv/legacy.js');
      expect(order.indexOf(view)).toBeGreaterThan(1);
      const body = code(ENTRY);
      const lastImport = body.lastIndexOf('\nimport ');
      const profile = body.indexOf('applyDeviceProfile(document.documentElement)');
      expect(profile).toBeGreaterThan(lastImport);
      expect(body.indexOf('start(document')).toBeGreaterThan(profile);
      // …and the page loads this entry, not the view: the view's JSX module
      // first would run Solid before the polyfills.
      expect(read(page)).toMatch(new RegExp(`<script type="module" src="/${entry.replace('.', '\\.')}"></script>`));
    });
  }
});

describe('Promise.allSettled', () => {
  it('is given by the SDK\'s polyfills (Chrome 76), for Vite\'s preload helper, which a lazy import() brings into the build — not by legacy.ts', async () => {
    (Promise as { allSettled?: unknown }).allSettled = undefined;
    vi.resetModules();
    await import('../src/tv/legacy.js');
    // legacy.ts is the app's, for what the polyfills do not cover: it repeats none of them.
    expect(Promise.allSettled).toBeUndefined();
    await import('@khimo/bli-app/polyfills');
    expect(typeof Promise.allSettled).toBe('function');
    const results = await Promise.allSettled([Promise.resolve(1), Promise.reject(new Error('no')), 3]);
    expect(results).toEqual([
      { status: 'fulfilled', value: 1 },
      { status: 'rejected', reason: new Error('no') },
      { status: 'fulfilled', value: 3 },
    ]);
  });

  it('leaves a browser\'s own Promise.allSettled alone', async () => {
    vi.resetModules();
    await import('@khimo/bli-app/polyfills');
    await import('../src/tv/legacy.js');
    expect(Promise.allSettled).toBe(realAllSettled);
  });
});
