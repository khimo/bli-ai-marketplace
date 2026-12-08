/**
 * The panel's tests: jsdom, Solid's development build (its diagnostics on),
 * the JSX compiled by Solid's compiler exactly as the dev server compiles it
 * (bliSolid(), as in vite.config.ts), and the SDK imported from the vendored
 * packages in node_modules, so what passes here is what ships.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import { bliSolid } from '@khimo/bli-app/vite';

const app = path.resolve(import.meta.dirname);

const BLAPP = JSON.parse(readFileSync(path.join(app, 'blapp.config.json'), 'utf8')) as { version: string };

export default defineConfig({
  root: app,
  // As in vite.config.ts: the version "What's new" compares against.
  define: { 'import.meta.env.APP_VERSION': JSON.stringify(BLAPP.version) },
  plugins: [bliSolid()],
  // The client build with its development diagnostics, never the server one.
  resolve: { conditions: ['development', 'browser'] },
  test: {
    name: '__APP_ID__',
    include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
    environment: 'jsdom',
    // Any Solid development diagnostic fails the test that printed it.
    setupFiles: ['test/diagnostics.ts'],
    // Inlined, so Vite resolves one Solid with the conditions above (the SDK's dist imports it too).
    server: { deps: { inline: [/solid-js/, /@solidjs\//, /@khimo\//] } },
    globals: false,
  },
});
