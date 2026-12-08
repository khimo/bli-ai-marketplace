/** demo.html's entry, with no JSX for the same reason as src/entry.ts: the polyfills and the profile before Solid renders. */
import '@khimo/bli-app/polyfills';
import './tv/legacy.js'; // what the app's own libraries name beyond the SDK's polyfills
import { applyDeviceProfile } from '@khimo/bli-app/core';

import { start } from './demo.jsx';

applyDeviceProfile(document.documentElement);
start(document.getElementById('root')!);
