/**
 * Signing in and accepting the terms, on a TV.
 *
 * The SDK's default dialogs are built for a tablet; this is the same flow drawn
 * for a screen three metres away and a remote, in this app's own look. It is
 * the first thing a viewer sees, so it carries the app's design, not a stock
 * form — see the `bli-app:ui` skill, "The design bar".
 *
 * Wired in App.tsx through BliApp's `login` and `terms` props; the session
 * logic itself (cookies, the 401 that must never reach the browser, the 451)
 * stays in the SDK, in `auth` and `terms`.
 *
 * The remote: up/down walk the fields and buttons, OK on a field opens the
 * TV's on-screen keyboard, OK on a button presses it. Back at this screen is
 * left to the TV, so the viewer can always leave.
 *
 * Focus starts on Request access: most viewers have no user name and only
 * press that (the gateway makes an account once someone presses its
 * button). Up reaches the fields. Without Request access it starts on the
 * user name. When a refused sign-in or a failed request brings the form
 * back, focus is where the viewer left it: the form stays mounted while a
 * sign-in runs, so the focused control keeps focus. The button-wait card
 * replaces the form, so when it comes back focus lands on the default,
 * Request access, which is what was pressed.
 *
 * "Keep me signed in" is a switch drawn as a <button role="switch">, not a
 * checkbox: OK on a focused button is a click, and press feedback and the
 * focus ring come with it. It starts on here (App.tsx passes `keepSignedIn`
 * to BliApp): a TV is signed in once and left signed in, and typing a password
 * with a remote is the cost of forgetting. The SDK stores the sign-in, for
 * every app on the gateway, only once the gateway has accepted it.
 */


import { createSignal, For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { ButtonNotPressedError, RegistrationInProgressError, type BliAuth, type BliServiceAgreement } from '@khimo/bli-app/auth';

import { createRemoteNavigation } from './focus.js';

/**
 * What happened, in terms of what the viewer should do next. The SDK's own
 * refusals ("not accepted", "no session") already say it, in their message.
 */
function describe(error: Error): string {
  if (error instanceof ButtonNotPressedError) return 'Nobody pressed the button on the gateway in time. Try again.';
  if (error instanceof RegistrationInProgressError) return 'The gateway is already waiting for its button. Give it a minute.';
  if ((error as { status?: number }).status === 401) return 'That user name and password were not accepted.';
  return error.message;
}

export function TvSignIn(props: { readonly auth: BliAuth; readonly appName: string; readonly allowRequestAccess?: boolean }): JSX.Element {
  const allowRequestAccess = (): boolean => props.allowRequestAccess ?? true;
  // Nothing of the app is mounted yet, so this screen drives the remote itself.
  // Back is the TV's: the viewer must always be able to leave.
  createRemoteNavigation({ onBack: () => false });

  const [username, setUsername] = createSignal('');
  const [password, setPassword] = createSignal('');
  const busy = (): boolean => props.auth.status === 'signing-in' || props.auth.status === 'awaiting-button';

  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    // auth.error carries a failure; the rejection is for callers who want it.
    props.auth.signIn(username(), password()).then(() => setPassword(''), () => undefined);
  };

  return (
    <Show when={props.auth.status !== 'awaiting-button'} fallback={
      <main class="session" aria-label="Waiting for the gateway">
        <div class="session__card">
          <p class="session__eyebrow">{props.appName}</p>
          <h1 class="session__title">Press the button on your gateway</h1>
          <p class="session__count" aria-live="polite">{props.auth.secondsRemaining}</p>
          <p class="session__note">
            The BeoLiving Intelligence gateway is waiting for you to confirm, at the device itself.
          </p>
        </div>
      </main>
    }>
      <main class="session" aria-label="Sign in">
        <form class="session__card" onSubmit={submit}>
          <p class="session__eyebrow">{props.appName}</p>
          <h1 class="session__title">Sign in</h1>

          <label class="session__field">
            <span class="session__label">User name</span>
            <input class="session__input" data-nav-default={allowRequestAccess() ? undefined : ''} value={username()}
                   autocomplete="username" autocapitalize="none" spellcheck={false}
                   onInput={(e) => setUsername(e.currentTarget.value)} />
          </label>

          <label class="session__field">
            <span class="session__label">Password</span>
            <input class="session__input" type="password" value={password()}
                   autocomplete="current-password"
                   onInput={(e) => setPassword(e.currentTarget.value)} />
          </label>

          <Show when={props.auth.canKeepSignedIn}>
            <div class="session__keep">
              <button class="session__toggle" type="button" role="switch" aria-checked={props.auth.keepSignedIn ? 'true' : 'false'}
                      onClick={() => props.auth.setKeepSignedIn(!props.auth.keepSignedIn)}>
                {/* The layout lives on this span: before Chrome 83 a <button>
                    cannot be a grid or flex container, and webOS 5 is Chrome 68. */}
                <span class="session__toggle-inner">
                  <span class="session__toggle-mark" aria-hidden="true" />
                  <span>Keep me signed in</span>
                </span>
              </button>
              <p class="session__keep-note">Remembered on this device, for every app.</p>
            </div>
          </Show>

          <Show when={props.auth.error}>{(error) => <p class="session__error" role="alert">{describe(error())}</p>}</Show>

          <button class="session__primary" type="submit" disabled={busy() || username() === ''}>
            {props.auth.status === 'signing-in' ? 'Signing in…' : 'Sign in'}
          </button>

          <Show when={allowRequestAccess()}>
            <div class="session__aside">
              <p class="session__note">No account yet?</p>
              <button class="session__secondary" type="button" disabled={busy()} data-nav-default=""
                      onClick={() => { props.auth.requestAccess().catch(() => undefined); }}>
                Request access
              </button>
            </div>
          </Show>
        </form>
      </main>
    </Show>
  );
}

/**
 * The TV's frame before it has anything to show: the header and the outline
 * of a shelf of tiles, in a quiet tone. The panel draws it while it waits
 * for the document; it has its own remote navigation, so this one has none.
 */
export function TvSkeleton(props: { readonly appName: string }): JSX.Element {
  return (
    <div class="tv skeleton" role="status" aria-busy="true" aria-label={`${props.appName}: loading`}>
      <header class="tv__header">
        <span class="skeleton__block skeleton__title" />
      </header>
      <For each={[0, 1]}>{() => (
        <section class="tv__shelf">
          <span class="skeleton__block skeleton__heading" />
          <div class="tv__row">
            <For each={[0, 1, 2]}>{() => <span class="tile skeleton__block skeleton__tile" />}</For>
          </div>
        </section>
      )}</For>
    </div>
  );
}

/**
 * BliApp's fallback: from the session check until the first publishing
 * document is in. Nothing of the app is mounted then — BliApp mounts the
 * panel once, with the house — so this screen drives the remote itself, as
 * the sign-in does, for the moments it is up. The terms do not depend on it:
 * while they are pending BliApp opens its gate and mounts the panel at once
 * (a 451 holds the document until they are accepted), and the panel's own
 * navigation drives them. It is never mounted together with the sign-in or
 * the panel, so the remote has exactly one driver. Back is the TV's.
 */
export function TvWaiting(props: { readonly appName: string }): JSX.Element {
  createRemoteNavigation({ onBack: () => false });
  return <TvSkeleton appName={props.appName} />;
}

/**
 * The gateway's terms, shown only while it refuses requests until they are
 * accepted. No "decline": declining leaves the app stalled, not signed out.
 * The text is focusable, so up/down scroll it before moving to Accept.
 */
export function TvTerms(props: { readonly terms: BliServiceAgreement }): JSX.Element {
  return (
    <Show when={props.terms.required}>
      <div class="session session--over" role="dialog" aria-modal="true" aria-label="Terms of service">
        <div class="session__card session__card--wide">
          <h1 class="session__title">Terms of service</h1>
          <Show when={props.terms.isLoading}><p class="session__note">Loading…</p></Show>
          <Show when={props.terms.error}>{(error) => <p class="session__error" role="alert">{error().message}</p>}</Show>
          <Show when={props.terms.agreement}>{(agreement) => (
            // Shown exactly as written: a legal text is not reformatted.
            // Focused first: the viewer reads before reaching Accept below.
            <pre class="session__terms" tabindex={0} data-nav-default="">{agreement().conditions}</pre>
          )}</Show>
          <button class="session__primary" type="button"
                  disabled={props.terms.isLoading || !props.terms.agreement}
                  onClick={() => { props.terms.accept().catch(() => undefined); }}>
            Accept
          </button>
        </div>
      </div>
    </Show>
  );
}
