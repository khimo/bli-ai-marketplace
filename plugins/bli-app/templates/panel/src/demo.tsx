/**
 * The panel over a synthetic house, with no gateway anywhere.
 *
 *   http://localhost:__PORT__/demo.html
 *
 * The real entry point cannot show anything without a gateway to sign in to,
 * which makes the panel impossible to look at — or to hand to somebody — while
 * it is being built. This mounts the SAME components over the SDK's mock
 * session (`createMockBli`).
 *
 * Vite serves any *.html at the project root in dev, and this one is not an
 * entry of the production build, so nothing about the mock ships in the
 * `.blapp`.
 */

import { render } from '@solidjs/web';
import { createMockBli } from '@khimo/bli-app/mock';

import { Panel } from './App.jsx';
import { DOCUMENT, INITIAL } from './demoHouse.js';
import './styles.css';

/** Renders into `root`; returns the dispose (a test unmounts it). */
export function start(root: HTMLElement): () => void {
  const mock = createMockBli({ publishing: DOCUMENT, initialState: INITIAL as never });
  return render(() => <mock.Provider><Panel /></mock.Provider>, root);
}
