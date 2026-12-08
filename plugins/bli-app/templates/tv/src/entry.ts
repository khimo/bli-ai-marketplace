/**
 * The entry module, with no JSX on purpose. Solid's compiler hoists its
 * @solidjs/web imports above a .tsx module's own, so polyfills imported at
 * the top of main.tsx would run after Solid, and Solid's development build
 * reads `globalThis` as it is evaluated, which Chrome 68 lacks. Imports run
 * in order, and every import runs before this module's own lines:
 *
 *   1. the SDK's polyfills (queueMicrotask, globalThis, Array.prototype.flat,
 *      Promise.allSettled): what Solid's runtime needs on an LG webOS 5 TV;
 *   2. src/tv/legacy.ts, for the app's own libraries (empty until a build
 *      names something the polyfills do not cover);
 *   3. main.tsx, which only DEFINES start(): a module that rendered as it was
 *      imported would render before step 4;
 *   4. the device profile: data-tier, data-motion, data-effects,
 *      data-capability and data-fx-* on <html>, so the very first paint
 *      already draws for this device (tv.css, "Rendering tiers"). Every
 *      device starts at the top tier; only measured slow frames step it down;
 *   5. start(): the first render.
 */
import '@khimo/bli-app/polyfills';
import './tv/legacy.js'; // what the app's own libraries name beyond the SDK's polyfills
import { applyDeviceProfile } from '@khimo/bli-app/core';

import { start } from './main.jsx';

applyDeviceProfile(document.documentElement);
start(document.getElementById('root')!);
