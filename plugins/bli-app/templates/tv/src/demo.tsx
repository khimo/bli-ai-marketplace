/**
 * The TV panel over a synthetic house, with no gateway anywhere.
 *
 *   http://localhost:<port>/demo.html — then drive it with the arrow keys,
 *   Enter for OK and Escape or Backspace for Back.
 *
 * This mounts the SAME components as the real entry point, over the SDK's
 * mock session (`createMockBli`). It is not an entry of the production build,
 * so nothing about the mock ships in the `.blapp`.
 */

import { render } from '@solidjs/web';
import { createMockBli } from '@khimo/bli-app/mock';

import { Panel } from './App.jsx';
import { DOCUMENT, INITIAL } from './demoHouse.js';
import './tv/tv.css';

/** Renders into `root`; returns the dispose (a test unmounts it). */
export function start(root: HTMLElement): () => void {
  const mock = createMockBli({ publishing: DOCUMENT, initialState: INITIAL as never });
  // No gateway, so no session: sign-out just says so.
  return render(() => (
    <mock.Provider>
      <Panel onSignOut={() => console.info('Sign out: the demo has no session to end.')} />
    </mock.Provider>
  ), root);
}
