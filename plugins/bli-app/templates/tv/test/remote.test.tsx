/**
 * What "operable with a remote" means, enforced on every screen of the app.
 *
 * Two rules, checked on what actually renders:
 *
 *   1. Every control is reachable: each button, field, link or other control
 *      on screen is one the arrows can land on — not disabled-looking but live,
 *      not a clickable <div>, not taken out with tabindex="-1".
 *   2. Nothing on screen relies on CSS Chrome 68 lacks (webOS TV 5), in
 *      inline styles too — the stylesheet test in tv.test.tsx cannot see those.
 *
 * Both are checked on the whole page, not on the mounted element: a dialog
 * (the sign-out question, a scene's Confirm) is rendered at the top of
 * <body>, outside it.
 *
 * Add every new screen of the app to SCREENS below. A screen that is not
 * listed is a screen nobody checked with a remote.
 */

// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createSignal, flush } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { PublishingDocument } from '@khimo/bli-app';
import type { BliAuth, BliServiceAgreement } from '@khimo/bli-app/auth';

import { Panel } from '../src/App.jsx';
import { DOCUMENT, INITIAL } from '../src/demoHouse.js';
import { createRemoteNavigation, KEY, navigable } from '../src/tv/focus.js';
import { TvSignIn, TvTerms } from '../src/tv/SessionScreens.jsx';
import { SignOutButton } from '../src/tv/SignOut.jsx';
import { cleanup, fireEvent, mount, mountMock, screen, settle, within } from './harness.jsx';

afterEach(cleanup);
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  // jsdom has no window.focus; a TV's frame does (focus.ts asks for it).
  window.focus = () => undefined;
});

const auth = (over: Partial<BliAuth> = {}): BliAuth => ({
  status: 'signed-out', isSignedIn: false, error: null, secondsRemaining: 0,
  keepSignedIn: true, canKeepSignedIn: true, setKeepSignedIn: () => undefined,
  signIn: async () => undefined, requestAccess: async () => undefined, signOut: async () => undefined,
  ...over,
}) as unknown as BliAuth;

const terms = (over: Partial<BliServiceAgreement> = {}): BliServiceAgreement => ({
  required: true, isLoading: false, error: null,
  agreement: { agreed: false, updated: 0, conditions: 'Clause one.\n\nClause two.' },
  accept: async () => undefined,
  ...over,
}) as unknown as BliServiceAgreement;

/** The main screen over the demo house (or a variant of it), drawn: its first scene is on screen. */
async function mainScreen(publishing: PublishingDocument = DOCUMENT): Promise<void> {
  mountMock(() => <Panel onSignOut={() => undefined} />, { publishing, initialState: INITIAL as never });
  await screen.findByRole('button', { name: /new Scene 0/ });
  await settle();
}

/**
 * The demo house with a light, a shade, a GPIO switch and a BUTTON put "On
 * camera view" in the camera's zone, beside the captured new Scene 3: every
 * kind of bubble, on the shelf and over the picture. (tv.test.tsx builds the
 * same zone and checks what each one sends; here, only that the remote
 * reaches them. Each test file stands alone: the TV overlay places a fixed
 * list of files.)
 */
function cameraHouse(): PublishingDocument {
  const doc = structuredClone(DOCUMENT) as unknown as { areas: Array<{ name: string; zones: Array<{ name: string; resources: unknown[] }> }> };
  const zona1 = doc.areas.find((a) => a.name === 'First floor')!.zones.find((z) => z.name === 'Zona1')!;
  const resource = (id: number, type: string, name: string, commands: string[], states: string[], hints: Record<string, boolean>) =>
    ({ id, type, name, hide: false, hints, commands, states, queries: [], events: [], capabilities: [], configuration: {} });
  zona1.resources.push(
    resource(1961, 'DIMMER', 'Gate light', ['SET'], ['LEVEL'], { cam: true }),
    resource(1962, 'SHADE', 'Garage blind', ['RAISE', 'LOWER', 'STOP'], ['LEVEL'], { cam: true, confirm: true }),
    resource(1963, 'GPIO', 'Garden pump', ['SET', 'TOGGLE'], ['STATE'], { cam: true }),
    resource(1964, 'BUTTON', 'Doorbell scene', ['PRESS'], [], { cam: true }),
  );
  return doc as unknown as PublishingDocument;
}

/** The camera opened full screen over `publishing`; its view. */
async function cameraView(publishing: PublishingDocument = DOCUMENT): Promise<HTMLElement> {
  await mainScreen(publishing);
  fireEvent.click(screen.getByRole('button', { name: /IPC0522E2/ }));
  await settle();
  return screen.getByRole('dialog', { name: /IPC0522E2/ });
}

/**
 * Every screen of the app, as the viewer can meet it: how to mount it, and
 * how to reach it from there. A dialog the main screen opens is a screen too.
 */
const SCREENS: Array<[string, () => void | Promise<void>]> = [
  ['the main screen', () => mainScreen()],
  ['the main screen, with a light, a shade, a switch and scenes over a camera\'s still', async () => {
    await mainScreen(cameraHouse());
    // Above the still, beside its button: controls the remote must reach too.
    screen.getByRole('button', { name: /Gate light/ });
  }],
  ['a camera, full screen, with the scene on its view', async () => {
    const view = await cameraView();
    // The bubble over the picture is a control the remote must reach too.
    within(view).getByRole('button', { name: /new Scene 3/ });
  }],
  ['a camera, full screen, with a light, a shade, a switch and scenes on its view', async () => {
    const view = await cameraView(cameraHouse());
    within(view).getByRole('button', { name: 'Close Garage blind' });
  }],
  ['a shade over a camera that asks first, asking', async () => {
    const view = await cameraView(cameraHouse());
    fireEvent.click(within(view).getByRole('button', { name: 'Open Garage blind' }));
    await settle();
    screen.getByRole('dialog', { name: 'Open Garage blind?' });
  }],
  ['a scene that asks first, asking', async () => {
    await mainScreen();
    fireEvent.click(screen.getByRole('button', { name: /new Scene 2/ }));
    await settle();
    screen.getByRole('dialog', { name: /new Scene 2/ });
  }],
  ['the sign-out question', () => {
    mount(() => <AskingSignOut />);
    // A Portal, at the top of <body>: the mounted element holds only the mark.
    screen.getByRole('dialog', { name: 'Sign out' });
  }],
  ['sign in', () => { mount(() => <TvSignIn auth={auth()} appName="Test" />); }],
  ['sign in, refused', () => { mount(() => <TvSignIn auth={auth({ error: Object.assign(new Error('x'), { status: 401 }) })} appName="Test" />); }],
  ['waiting for the gateway button', () => { mount(() => <TvSignIn auth={auth({ status: 'awaiting-button', secondsRemaining: 30 } as Partial<BliAuth>)} appName="Test" />); }],
  ['the terms', () => { mount(() => <TvTerms terms={terms()} />); }],
];

/**
 * The gateway's answer, given when the test says so: it arrives on a later
 * task, as a real one does, and the test decides which. (A timer here would
 * leave it to the test to wait for that task, and under load it may not.)
 */
const answers: Array<() => void> = [];
const answer = async (): Promise<void> => {
  for (const give of answers.splice(0)) give();
  flush();
  await settle();
};

/**
 * A sign-in screen whose auth moves through its states as the session's
 * does: busy (fields and buttons disabled, or the button-wait card), then
 * back to the form with an error.
 */
function LiveSignIn(props: { signIn: boolean }): JSX.Element {
  const [state, setState] = createSignal<Partial<BliAuth>>({ status: 'signed-out', error: null });
  const pending = (status: 'signing-in' | 'awaiting-button', error: Error) => new Promise<void>((resolve) => {
    setState({ status, error: null });
    answers.push(() => { setState({ status: props.signIn ? 'signed-in' : 'signed-out', error }); resolve(); });
  });
  return (
    <TvSignIn appName="Test" auth={auth({
      ...state(),
      signIn: () => pending('signing-in', Object.assign(new Error('x'), { status: 401 })),
      requestAccess: () => pending('awaiting-button', Object.assign(new Error('Nobody pressed the button on the gateway in time.'))),
    } as Partial<BliAuth>)} />
  );
}

/** The sign-out mark, already pressed: its question on screen. */
function AskingSignOut(): JSX.Element {
  return <SignOutButton onSignOut={() => undefined} appName="Test" startAsking />;
}

/** Controls a pointer could use, whether or not the remote can. */
const CONTROLS = 'button, input:not([type="hidden"]), select, textarea, a[href], [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], [onclick]';

function unreachable(root: HTMLElement): string[] {
  const reach = new Set(navigable(root));
  return Array.from(root.querySelectorAll<HTMLElement>(CONTROLS))
    .filter((el) => !(el as HTMLButtonElement).disabled && !reach.has(el))
    .map((el) => el.outerHTML.slice(0, 120));
}

function chrome68Inline(root: HTMLElement): string[] {
  const problems: string[] = [];
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[style]'))) {
    const style = el.getAttribute('style') ?? '';
    if (/(^|;)\s*inset\s*:/.test(style)) problems.push(`${el.tagName}: inset (Chrome 87)`);
    if (/(^|;)\s*(row-|column-)?gap\s*:/.test(style) && /display\s*:\s*(inline-)?flex/.test(style)) problems.push(`${el.tagName}: flexbox gap (Chrome 84)`);
    if (/\b(min|max|clamp)\(/.test(style)) problems.push(`${el.tagName}: min()/max()/clamp() (Chrome 79)`);
    if (/aspect-ratio/.test(style)) problems.push(`${el.tagName}: aspect-ratio (Chrome 88)`);
  }
  return problems;
}

describe('every screen works with a remote', () => {
  for (const [name, draw] of SCREENS) {
    it(`${name}: every control can be reached`, async () => {
      await draw();
      await settle();
      expect(document.body.querySelector('*')).toBeTruthy();
      expect(unreachable(document.body)).toEqual([]);
    });

    it(`${name}: no inline style Chrome 68 drops`, async () => {
      await draw();
      await settle();
      expect(document.body.querySelector('*')).toBeTruthy();
      expect(chrome68Inline(document.body)).toEqual([]);
    });
  }

  it('a control the remote cannot reach is caught', () => {
    const container = mount(() => <div><button type="button" tabindex={-1}>Hidden from the remote</button><div role="button">Clickable div</div></div>);
    expect(unreachable(container)).toHaveLength(2);
  });
});

// --- the sign-in screen, driven like a remote -----------------------------------

/** Stack the controls in a column, as the stylesheet draws them. */
function column(): HTMLElement[] {
  const items = navigable(document);
  items.forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: 100, right: 500, top: i * 100, bottom: i * 100 + 80, x: 100, y: i * 100, width: 400, height: 80, toJSON: () => ({}) }) as DOMRect;
  });
  return items;
}

const press = (keyCode: number, key = 'Unidentified') =>
  fireEvent.keyDown(document.activeElement ?? document.body, { keyCode, key });

describe('signing in with a remote', () => {
  it('starts on Request access — most viewers press only that — and up reaches every field', async () => {
    mount(() => <TvSignIn auth={auth()} appName="Test" />);
    await settle();
    const request = screen.getByRole('button', { name: 'Request access' });
    expect(document.activeElement).toBe(request);
    // Sign in stays disabled — and out of the remote's way — until a name is typed.
    expect(navigable(document).map((el) => el.textContent || el.getAttribute('autocomplete')))
      .toEqual(['username', 'current-password', 'Keep me signed in', 'Request access']);
    const up = column();
    for (const expected of up.slice(0, -1).reverse()) {
      press(KEY.UP);
      expect(document.activeElement).toBe(expected);
    }
    const name = screen.getByLabelText('User name');
    expect(document.activeElement).toBe(name);
  });

  it('without Request access, starts on the user name', async () => {
    mount(() => <TvSignIn auth={auth()} appName="Test" allowRequestAccess={false} />);
    await settle();
    expect(document.activeElement).toBe(screen.getByLabelText('User name'));
  });

  it('down walks every control in order', async () => {
    mount(() => <TvSignIn auth={auth()} appName="Test" />);
    await settle();
    const name = screen.getByLabelText('User name') as HTMLInputElement;
    name.focus();
    fireEvent.input(name, { target: { value: 'tv' } });
    const order = column();
    expect(order.map((el) => el.textContent || el.getAttribute('autocomplete')))
      .toEqual(['username', 'current-password', 'Keep me signed in', 'Sign in', 'Request access']);
    for (const expected of order.slice(1)) {
      press(KEY.DOWN);
      expect(document.activeElement).toBe(expected);
    }
    press(KEY.UP);
    expect(document.activeElement).toBe(order[3]);
  });

  it('offers to keep the TV signed in, on as the app starts it, and OK turns it off', async () => {
    const chosen: boolean[] = [];
    mount(() => <TvSignIn auth={auth({ setKeepSignedIn: (keep: boolean) => { chosen.push(keep); } } as Partial<BliAuth>)} appName="Test" />);
    await settle();
    const keep = screen.getByRole('switch', { name: 'Keep me signed in' });
    expect(keep.getAttribute('aria-checked')).toBe('true');
    expect(keep.tagName).toBe('BUTTON'); // OK on a focused button is a click: no key handling of its own
    expect(screen.getByText(/remembered on this device/i)).toBeTruthy();
    fireEvent.click(keep);
    expect(chosen).toEqual([false]);
  });

  it('shows it off when it is off, and OK turns it on', async () => {
    const chosen: boolean[] = [];
    mount(() => <TvSignIn auth={auth({ keepSignedIn: false, setKeepSignedIn: (keep: boolean) => { chosen.push(keep); } } as Partial<BliAuth>)} appName="Test" />);
    await settle();
    const keep = screen.getByRole('switch', { name: 'Keep me signed in' });
    expect(keep.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(keep);
    expect(chosen).toEqual([true]);
  });

  it('offers nothing where remembering is switched off', async () => {
    mount(() => <TvSignIn auth={auth({ canKeepSignedIn: false } as Partial<BliAuth>)} appName="Test" />);
    await settle();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('left and right move the caret inside a field, and only leave it at an end', async () => {
    mount(() => <TvSignIn auth={auth()} appName="Test" />);
    await settle();
    const name = screen.getByLabelText('User name') as HTMLInputElement;
    name.focus();
    fireEvent.input(name, { target: { value: 'abc' } });
    name.setSelectionRange(1, 1);
    const left = new KeyboardEvent('keydown', { keyCode: KEY.LEFT, bubbles: true, cancelable: true } as KeyboardEventInit);
    name.dispatchEvent(left);
    expect(left.defaultPrevented).toBe(false); // the browser moves the caret
    expect(document.activeElement).toBe(name);
  });

  it('submits with what was typed', async () => {
    const calls: string[][] = [];
    mount(() => <TvSignIn auth={auth({ signIn: async (u: string, p: string) => { calls.push([u, p]); } } as Partial<BliAuth>)} appName="Test" />);
    await settle();
    fireEvent.input(screen.getByLabelText('User name'), { target: { value: 'tv' } });
    fireEvent.input(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(calls).toEqual([['tv', 'secret']]);
  });

  it('a refused sign-in comes back with focus where the viewer was, not on Request access', async () => {
    mount(() => <LiveSignIn signIn={false} />);
    await settle();
    fireEvent.input(screen.getByLabelText('User name'), { target: { value: 'tv' } });
    const signIn = screen.getByRole('button', { name: 'Sign in' });
    signIn.focus();
    fireEvent.click(signIn);
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    await answer();
    expect(screen.getByRole('alert').textContent).toMatch(/not accepted/);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sign in' }));
  });

  it('a failed Request access comes back on Request access', async () => {
    mount(() => <LiveSignIn signIn={false} />);
    await settle();
    const request = screen.getByRole('button', { name: 'Request access' });
    expect(document.activeElement).toBe(request);
    fireEvent.click(request);
    await settle();
    expect(screen.queryByRole('alert')).toBeNull();
    await answer();
    expect(screen.getByRole('alert').textContent).toMatch(/in time/);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Request access' }));
  });

  it('says why a sign-in was refused', async () => {
    mount(() => <TvSignIn auth={auth({ error: Object.assign(new Error('x'), { status: 401 }) })} appName="Test" />);
    expect(screen.getByRole('alert').textContent).toMatch(/not accepted/);
  });

  it('leaves Back to the TV, so the viewer can always leave', async () => {
    mount(() => <TvSignIn auth={auth()} appName="Test" />);
    await settle();
    const back = new KeyboardEvent('keydown', { keyCode: KEY.BACK, bubbles: true, cancelable: true } as KeyboardEventInit);
    document.activeElement!.dispatchEvent(back);
    expect(back.defaultPrevented).toBe(false);
  });
});

describe('the terms with a remote', () => {
  it('focuses the text first, so it is read before Accept', async () => {
    // The app's navigation drives the remote while the terms are up, as in App.tsx.
    mount(() => <><Navigated /><TvTerms terms={terms()} /></>);
    await settle();
    expect(document.activeElement?.className).toBe('session__terms');
  });

  it('up/down scroll the text before moving on to Accept', async () => {
    // The app's navigation drives the remote while the terms are up, as in App.tsx.
    mount(() => <><Navigated /><TvTerms terms={terms()} /></>);
    await settle();
    const text = document.activeElement as HTMLElement;
    // jsdom lays nothing out and ignores scrollTop: give the text a size.
    // …and say what the stylesheet does (tv.css: overflow-y: auto), which jsdom does not read.
    text.style.overflowY = 'auto';
    let top = 0;
    Object.defineProperty(text, 'scrollHeight', { value: 1000 });
    Object.defineProperty(text, 'clientHeight', { value: 400 });
    Object.defineProperty(text, 'scrollTop', { get: () => top, set: (v: number) => { top = v; } });
    column();
    press(KEY.DOWN);
    expect(document.activeElement).toBe(text);
    expect(text.scrollTop).toBeGreaterThan(0);
    text.scrollTop = 600; // the end
    press(KEY.DOWN);
    expect(document.activeElement?.textContent?.trim()).toBe('Accept');
  });

  it('is gone once the gateway no longer asks', () => {
    const container = mount(() => <TvTerms terms={terms({ required: false })} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('signing out with a remote', () => {
  it('the main screen offers it, unless the app was asked to have none', async () => {
    await mainScreen();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    cleanup();
    mountMock(() => <Panel />);
    await screen.findByRole('button', { name: /new Scene 0/ });
    await settle();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  it('asks first, holds focus on staying, and Back cancels', async () => {
    const signedOut: string[] = [];
    // The navigation is the app's; mount one here as the app does.
    mount(() => <><Navigated /><SignOutButton onSignOut={() => signedOut.push('out')} appName="Test" /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await settle();
    expect(screen.getByRole('dialog', { name: 'Sign out' })).toBeTruthy();
    // At the top of the page: nothing around the mark can clip or cover it.
    expect(screen.getByRole('dialog', { name: 'Sign out' }).parentElement).toBe(document.body);
    expect(document.activeElement?.textContent?.trim()).toBe('Stay signed in');
    press(KEY.BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(signedOut).toEqual([]);
  });

  it('signs out once confirmed', async () => {
    const signedOut: string[] = [];
    mount(() => <SignOutButton onSignOut={() => signedOut.push('out')} appName="Test" />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign out' }).find((b) => b.className === 'session__secondary')!);
    expect(signedOut).toEqual(['out']);
  });
});

/** The app's remote navigation, as App.tsx mounts it, with Back left to the TV. */
function Navigated(): JSX.Element {
  createRemoteNavigation({ onBack: () => false });
  return null;
}
