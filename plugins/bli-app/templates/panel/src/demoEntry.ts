/** demo.html's entry, with no JSX for the same reason as src/entry.ts: the polyfills and the profile before Solid renders. */
import '@khimo/bli-app/polyfills';
import { applyDeviceProfile } from '@khimo/bli-app/core';

import { start } from './demo.jsx';

applyDeviceProfile(document.documentElement);
start(document.getElementById('root')!);
