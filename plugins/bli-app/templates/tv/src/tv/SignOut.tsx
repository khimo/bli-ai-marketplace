/**
 * Signing out: a small mark in the top-right corner, and a question.
 *
 * Every app offers it unless its author asked for none (then drop the prop
 * `onSignOut` in App.tsx and say so in the README). It stays out of the way —
 * an icon at the edge of the safe margin — and opens up into a label when the
 * remote lands on it, so the viewer knows what OK will do.
 *
 * It asks first: on a TV, signing in again means typing a password with a
 * remote. Cancel holds focus, and Back cancels (`data-nav-back`).
 */

import { createSignal, Show } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';

export function SignOutButton(props: {
  readonly onSignOut: () => void;
  readonly appName: string;
  /** Open with the question showing: for tests, which check every screen. */
  readonly startAsking?: boolean;
}): JSX.Element {
  // Only the first value counts: a test opens it asking, nothing re-opens it.
  const [asking, setAsking] = createSignal(props.startAsking ?? false);
  return (
    <>
      <button type="button" class="signout" aria-label="Sign out" onClick={() => setAsking(true)}>
        {/* The layout lives on this span: before Chrome 83 a <button> cannot
            be a grid or flex container, and webOS 5 is Chrome 68. */}
        <span class="signout__inner">
          <span class="signout__icon" aria-hidden="true" />
          <span class="signout__label">Sign out</span>
        </span>
      </button>
      {/* At the top of the page, so nothing around the mark can clip it. */}
      <Show when={asking()}>
        <Portal mount={document.body}>
          <div class="session session--over" role="dialog" aria-modal="true" aria-label="Sign out">
            <div class="session__card">
              <p class="session__eyebrow">{props.appName}</p>
              <h1 class="session__title">Sign out of this TV?</h1>
              <p class="session__note">You will need the user name and password to sign in again.</p>
              <button type="button" class="session__primary" data-nav-default="" data-nav-back=""
                      onClick={() => setAsking(false)}>
                Stay signed in
              </button>
              <button type="button" class="session__secondary"
                      onClick={() => { setAsking(false); props.onSignOut(); }}>
                Sign out
              </button>
            </div>
          </div>
        </Portal>
      </Show>
    </>
  );
}
