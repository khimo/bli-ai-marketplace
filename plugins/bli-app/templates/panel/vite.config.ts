import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { bliSolid } from '@khimo/bli-app/vite';
import { bliMockup } from '@khimo/bli-app/mockup';

import { DOCUMENT, INITIAL } from './src/demoHouse';

/**
 * Where the gateway is. The dev server forwards straight to it — no bridge.
 *
 * `BLI_BRIDGE` still works for a gateway whose image predates `/ws/hip`: point
 * it at a running `bli-hip-bridge` (a tool in the SDK's source repository) and
 * everything below targets that instead.
 * Nothing is auto-detected; you say which one you want.
 *
 *   BLI_BOX=<gateway address> npm run dev
 *
 * With neither set, the dev server IS the gateway: bli-mockup answers the
 * same endpoints with the house in src/demoHouse.ts, signs in `demo` / `demo`
 * (`BLI_MOCKUP_USER` / `BLI_MOCKUP_PASSWORD` to change it), grants a
 * requested account at once, and echoes every command back as state.
 * `BLI_MOCKUP_TERMS=1` makes it ask for the terms of service first.
 * `BLI_MOCKUP_HLS=<dir>` serves an HLS stream from that directory
 * (`index.m3u8` and its segments) for every camera, so a live view can be
 * seen handing over from MJPEG to video; without it `/hls/` answers 404 and
 * the MJPEG stays. `BLI_MOCKUP_MEDIAMTX=1.21` serves that stream as mediamtx
 * 1.21.1 and later do (HLS sessions, 404 from a closed muxer) instead of the
 * gateway's 0.23. `BLI_MOCKUP_BLOBS=<dir>` serves `/blob/<file>` (images) from
 * that directory; without it `/blob/` answers 404, as for a file the house
 * does not have.
 */
const TARGET =
  process.env.BLI_BRIDGE ?? (process.env.BLI_BOX ? `http://${process.env.BLI_BOX}` : undefined);

const mockup = TARGET
  ? []
  : [bliMockup({
      document: DOCUMENT,
      initial: INITIAL,
      users: { [process.env.BLI_MOCKUP_USER ?? 'demo']: process.env.BLI_MOCKUP_PASSWORD ?? 'demo' },
      termsRequired: process.env.BLI_MOCKUP_TERMS === '1',
      ...(process.env.BLI_MOCKUP_HLS ? { hls: process.env.BLI_MOCKUP_HLS } : {}),
      ...(process.env.BLI_MOCKUP_MEDIAMTX === '1.21' ? { mediamtx: '1.21' as const } : {}),
      ...(process.env.BLI_MOCKUP_BLOBS ? { blobs: process.env.BLI_MOCKUP_BLOBS } : {}),
    })];

/**
 * One rule for every forwarded path.
 *
 * `changeOrigin` rewrites `Host` to the gateway; `headers.Origin` then makes
 * `Origin` agree with it. That pairing is not cosmetic — the gateway refuses a
 * WebSocket upgrade whose `Origin` host differs from `Host` (WebSocket has no
 * CORS preflight, so that comparison is the only CSRF defence it has), and a
 * page on localhost cannot set either header itself.
 *
 * Authentication is NOT injected here. The browser signs in through this same
 * proxy, so the gateway's session cookie is stored against the dev server and
 * travels on the upgrade by itself — exactly what happens to an installed app
 * on the gateway's own origin.
 */
const forward = (target: string, extra: Record<string, unknown> = {}) => ({
  target,
  changeOrigin: true,
  headers: { Origin: target },
  ...extra,
});

// Must match "id" in blapp.config.json: an installed app is served from
// /apps/<id>/, and `base` is what makes the built asset URLs point there.
const APP_ID = '__APP_ID__';

/*
 * Deliberately the SAME allowlist the per-app Content-Security-Policy
 * enforces, endpoint for endpoint — NOT a broad '/a' rule. Dev is then as
 * restrictive as an installed app, so reaching for something that would be
 * blocked after install fails here instead, while the cause is obvious.
 *
 * Adding to this list without adding to the policy is how a panel ships
 * broken. Do not.
 */
function proxyTo(target: string) {
  return {
    '/ws/hip': forward(target, { target: target.replace(/^http/, 'ws'), ws: true }),
    '/blgwpservices.json': forward(target),      // the project tree, and signing in
    '/productDetails.js': forward(target),       // a SCRIPT assigning window.productDetails
    '/a/edit/user': forward(target),             // requesting an account of your own
    '/a/edit/serviceAgreement': forward(target), // reading and accepting the terms
    '/a/logout': forward(target),                // signing out
    '/a/webview': forward(target),               // MJPEG and snapshot cameras
    '/hls': forward(target),                     // HLS camera streams
    // Images and media only: /blob/ is in img-src and media-src but NOT
    // connect-src, so it can be shown and never fetched.
    '/blob': forward(target),
  };
}

/*
 * The app's version, from blapp.config.json: the one place it is written, so
 * "What's new" and the bundle can never disagree about it.
 */
const BLAPP = JSON.parse(readFileSync(new URL('./blapp.config.json', import.meta.url), 'utf8')) as { version: string };

/** Audio and video, by extension: kept out of inlining (build.assetsInlineLimit). */
const MEDIA = /\.(mp4|webm|ogv|mov|m4v|mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i;

export default defineConfig(({ command, isPreview }) => ({
  define: { 'import.meta.env.APP_VERSION': JSON.stringify(BLAPP.version) },
  // In dev the app is served at the root; the build (and its preview, which
  // serves the build) under /apps/.
  base: command === 'build' || isPreview ? `/apps/${APP_ID}/` : '/',
  build: {
    // The oldest browser an app meets: LG webOS 5 TVs run Chrome 68. Vite's
    // default target is newer, so syntax such as `?.` and `??` would ship as
    // written and the app would be a blank page there. Every app is
    // installable on any screen, so every app targets it. That makes it
    // parse and run on a TV, not look right there: this panel's flex `gap`
    // is Chrome 84, so its spacing collapses on Chrome 68. A panel meant for
    // a TV starts from the TV template (apply-tv), which avoids it. What
    // Solid's runtime needs beyond Chrome 68's APIs (queueMicrotask,
    // globalThis, Array.prototype.flat) the SDK's polyfills add, imported
    // first by src/entry.ts.
    target: 'chrome68',
    // Audio and video are never inlined. Vite turns an imported file under
    // 4 kB into a data: URI, and the per-app Content-Security-Policy refuses
    // data: for media (media-src names the app's own directory and blob:).
    // Imported, a clip is a file named by its content (clip-<hash>.mp4): the
    // gateway caches an app's files for ten years, so only a new name reaches
    // a device that loaded the old one. Everything else keeps Vite's rule.
    assetsInlineLimit: (file: string) => (MEDIA.test(file) ? false : undefined),
    modulePreload: {
      // The polyfill is injected as an INLINE <script>, which the per-app
      // Content-Security-Policy blocks — script-src names the app's own
      // directory and carries no 'unsafe-inline', so the page would not run
      // at all. Every browser this SDK targets supports modulepreload.
      polyfill: false,
    },
  },
  // bliSolid(): the SDK's Vite plugin. It compiles the JSX with Solid's own
  // compiler, and serves Solid's development build (its diagnostics on) in
  // dev only. No hot reload: a change reloads the page.
  plugins: [bliSolid(), ...mockup],
  server: {
    port: __PORT__,
    host: true,
    proxy: TARGET ? proxyTo(TARGET) : {},
  },
}));
