/**
 * What's new on a TV: the same changelog, the same once-after-an-update rule
 * as any panel (src/whatsNew.ts), operated with the remote.
 *
 *   · after an update it opens by itself, with "Got it" holding focus, so OK
 *     closes it and so does Back;
 *   · the changelog text above it takes focus on Up, so a long one scrolls;
 *   · "What's new" on the main screen opens the whole changelog, and is a
 *     control the arrows reach.
 */

// @vitest-environment jsdom

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JSX } from '@solidjs/web';

import { createRemoteNavigation, KEY, navigable } from '../src/tv/focus.js';
import { TvWhatsNew } from '../src/tv/WhatsNew.jsx';
import { cleanup, fireEvent, mount as mountView, screen, settle } from './harness.jsx';

const CHANGELOG = `# Changelog

## 1.2.0

- Scenes start faster.

## 1.1.0

- Cameras open full screen. <img src=x onerror=alert(1)>

## 1.0.0

- First release.
`;

const STORE = 'bli-whats-new:tv-app';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  window.focus = () => undefined;
});
beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => new Response(CHANGELOG, { status: 200 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

/** The app's remote navigation, as App.tsx mounts it, with Back left to the TV. */
function Navigated(): JSX.Element {
  createRemoteNavigation({ onBack: () => false });
  return null;
}

/** Mounted with the app's navigation, and the changelog read: the fetch and its text settle. */
const mount = async (version: string, ui: () => JSX.Element = () => <TvWhatsNew appId="tv-app" version={version} />): Promise<void> => {
  mountView(() => <><Navigated />{ui()}</>);
  await settle();
};

const press = (keyCode: number) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { keyCode, key: 'Unidentified' });

describe("What's new with a remote", () => {
  it('shows nothing on a first install', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('## 1.2.0\n\n- First release.\n', { status: 200 })));
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(STORE)).toBe('1.2.0');
  });

  it('nothing remembered and several entries is a fresh install too: it stays closed', async () => {
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(STORE)).toBe('1.2.0');
  });

  it('after an update opens by itself, on "Got it", and OK closes it for good', async () => {
    localStorage.setItem(STORE, '1.0.0');
    await mount('1.2.0');
    const dialog = screen.getByRole('dialog', { name: "What's new" });
    expect(dialog.parentElement).toBe(document.body);
    expect(dialog.textContent).toContain('Scenes start faster.');
    expect(dialog.textContent).toContain('Cameras open full screen.');
    expect(dialog.textContent).not.toContain('First release.');
    expect(document.activeElement?.textContent?.trim()).toBe('Got it');
    fireEvent.click(document.activeElement!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(STORE)).toBe('1.2.0');
  });

  it('Back closes it too, and it is not shown again', async () => {
    localStorage.setItem(STORE, '1.1.0');
    await mount('1.2.0');
    expect(screen.getByRole('dialog', { name: "What's new" })).toBeTruthy();
    press(KEY.BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(STORE)).toBe('1.2.0');
    cleanup();
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the text is reachable, so a long changelog scrolls with up and down', async () => {
    localStorage.setItem(STORE, '1.0.0');
    await mount('1.2.0');
    const dialog = screen.getByRole('dialog', { name: "What's new" });
    const reach = navigable(dialog);
    expect(reach.map((el) => el.className)).toEqual(['whatsnew__text', 'session__primary']);
  });

  it('"What\'s new" opens the whole changelog, drawn as text', async () => {
    localStorage.setItem(STORE, '1.2.0');
    await mount('1.2.0');
    const open = screen.getByRole('button', { name: "What's new" });
    expect(navigable(document)).toContain(open);
    fireEvent.click(open);
    const dialog = screen.getByRole('dialog', { name: "What's new" });
    expect(dialog.textContent).toContain('First release.');
    expect(dialog.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(dialog.querySelector('img')).toBeNull();
  });

  it('remembers the version as it opens: left without closing (the TV switched off), it does not open again', async () => {
    localStorage.setItem(STORE, '1.0.0');
    await mount('1.2.0');
    expect(screen.getByRole('dialog', { name: "What's new" })).toBeTruthy();
    // Not closed: the viewer turned the TV off with it on screen.
    expect(localStorage.getItem(STORE)).toBe('1.2.0');
    cleanup();
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a storage that refuses to write: it opens once on this page, not on every remount', async () => {
    localStorage.setItem('bli-whats-new:full-tv', '1.0.0');
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    try {
      await mount('1.2.0', () => <TvWhatsNew appId="full-tv" version="1.2.0" />);
      expect(screen.getByRole('dialog', { name: "What's new" })).toBeTruthy();
      cleanup();
      await mount('1.2.0', () => <TvWhatsNew appId="full-tv" version="1.2.0" />);
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally { setItem.mockRestore(); }
  });

  it('a list item wrapped onto indented lines is one item, and numbered lists are items too', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(
      '## 1.2.0\n\n### Fixed\n\n- First item that\n  wraps here.\n- Second.\n\n1. Numbered\n   and wrapped.\n',
      { status: 200 },
    )));
    localStorage.setItem(STORE, '1.2.0');
    await mount('1.2.0');
    fireEvent.click(screen.getByRole('button', { name: "What's new" }));
    const dialog = screen.getByRole('dialog', { name: "What's new" });
    expect([...dialog.querySelectorAll('li')].map((li) => li.textContent))
      .toEqual(['First item that wraps here.', 'Second.', 'Numbered and wrapped.']);
    expect(dialog.textContent).toContain('Fixed'); // a ### subheading is shown
  });

  it('closing it gives focus back to its control, with OK and with Back', async () => {
    localStorage.setItem(STORE, '1.2.0');
    await mount('1.2.0');
    const control = screen.getByRole('button', { name: "What's new" });
    const open = async (): Promise<void> => {
      // Focus moves into a dialog as it appears (focus.ts watches the page).
      fireEvent.click(control);
      await settle();
    };
    control.focus();
    await open();
    expect(document.activeElement?.textContent?.trim()).toBe('Got it');
    fireEvent.click(document.activeElement!); // OK on "Got it"
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(control);
    await open();
    expect(screen.getByRole('dialog', { name: "What's new" })).toBeTruthy();
    press(KEY.BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(control);
  });

  it('reads the changelog the gateway publishes for this app, and in a build never a fixed name', async () => {
    const fetched = vi.fn(async () => new Response(CHANGELOG, { status: 200 }));
    vi.stubGlobal('fetch', fetched);
    await mount('1.2.0', () => <TvWhatsNew appId="tv-app" version="1.2.0" published="http://gw/apps/tv-app/changelog.5d1e09ab.md?v=1.2.0" />);
    expect((fetched.mock.calls[0] as unknown[])[0]).toBe('http://gw/apps/tv-app/changelog.5d1e09ab.md?v=1.2.0');
    cleanup();
    fetched.mockClear();
    vi.stubEnv('DEV', false);
    try {
      await mount('1.2.0');
      expect(fetched).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: "What's new" })).toBeNull();
    } finally { vi.unstubAllEnvs(); }
  });

  it('in development, the source changelog of this version', async () => {
    const fetched = vi.fn(async () => new Response(CHANGELOG, { status: 200 }));
    vi.stubGlobal('fetch', fetched);
    await mount('1.2.0');
    expect((fetched.mock.calls[0] as unknown[])[0]).toBe('./CHANGELOG.md?v=1.2.0');
  });

  it('an app without a changelog offers nothing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
    localStorage.setItem(STORE, '1.0.0');
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: "What's new" })).toBeNull();
  });
});
