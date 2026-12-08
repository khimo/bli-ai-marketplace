/**
 * The production entry's renderer (src/entry.ts runs first: the SDK's
 * polyfills, src/tv/legacy.ts and the device profile, then calls start).
 * Solid has no StrictMode.
 */
import { render } from '@solidjs/web';

import { App } from './App.jsx';
import './tv/tv.css';

/** Renders into `root`; returns the dispose (a test unmounts it). */
export function start(root: HTMLElement): () => void {
  return render(() => <App />, root);
}
