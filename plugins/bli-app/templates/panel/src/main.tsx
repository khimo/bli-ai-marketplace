/** The production entry's renderer (src/entry.ts runs first, then calls start). No StrictMode: Solid has none. */
import { render } from '@solidjs/web';

import { App } from './App.jsx';
import './styles.css';

/** Renders into `root`; returns the dispose (a test unmounts it). */
export function start(root: HTMLElement): () => void {
  return render(() => <App />, root);
}
