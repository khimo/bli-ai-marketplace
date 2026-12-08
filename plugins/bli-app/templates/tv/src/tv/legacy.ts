/**
 * What LG webOS 5 (Chrome 68) lacks at runtime, for code this panel did not
 * write and the SDK does not cover. Imported by src/entry.ts and
 * src/demoEntry.ts right after the SDK's polyfills, before anything else.
 *
 * The SDK's polyfills (`@khimo/bli-app/polyfills`) already give
 * Solid's runtime, and anything after it, `globalThis`, `queueMicrotask`,
 * `Array.prototype.flat` and `Promise.allSettled` — the last also for Vite's
 * preload helper, which a lazy import() (LiveCamera's hls.js) brings in. So
 * this module starts empty: it is where a library of the app's own goes when
 * it names something newer.
 *
 * The bundler's Chrome 68 gate reads syntax only, so a library that merely
 * NAMES a newer global passes the build and throws on the TV. Add here only
 * what a build actually names — tv-verify reads the build for it, and says
 * what is neither guarded nor shimmed; by hand:
 *   grep -o 'globalThis\|queueMicrotask\|\.flat(\|flatMap\|fromEntries\|\.at(\|replaceAll\|structuredClone\|matchAll\|allSettled\|hasOwn(' dist/assets/*.js
 *
 * It is a module, not an inline <script>: the gateway's per-app
 * Content-Security-Policy has no 'unsafe-inline', and an inline script would
 * leave the page blank.
 */

export {};
