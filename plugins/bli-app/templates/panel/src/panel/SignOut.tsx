/**
 * Signing out: a small mark at the end of the app bar, and a question.
 *
 * Every app offers it unless its author asked for none (then App stops
 * passing `onSignOut`, and the README says why). On a wall panel, signing in
 * again means finding the password, so it asks first.
 */

import { createSignal, Show } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';

export function SignOutButton(props: { readonly onSignOut: () => void }): JSX.Element {
  const [asking, setAsking] = createSignal(false);
  return (
    <>
      <button type="button" class="signout" aria-label="Sign out" title="Sign out" onClick={() => setAsking(true)}>
        <span class="signout__icon" aria-hidden="true" />
      </button>
      {/* At the top of the page, so nothing around the mark can clip it. */}
      <Show when={asking()}>
        <Portal mount={document.body}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label="Sign out"
               onClick={(event) => { if (event.target === event.currentTarget) setAsking(false); }}>
            <div class="sheet__card">
              <h2>Sign out of this panel?</h2>
              <p class="muted">You will need the user name and password to sign in again.</p>
              <div class="sheet__actions">
                <button type="button" class="button" data-nav-back onClick={() => setAsking(false)}>Stay signed in</button>
                <button type="button" class="button button--quiet" onClick={() => { setAsking(false); props.onSignOut(); }}>
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </Portal>
      </Show>
    </>
  );
}
