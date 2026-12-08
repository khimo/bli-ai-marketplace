/**
 * What's new: the app says what changed, once, after an update.
 *
 * The bundle ships CHANGELOG.md beside index.html (the bundler refuses a
 * build without an entry for its version), so the app reads `./CHANGELOG.md`
 * — inside its own directory, which the policy grants. A device that
 * remembers no version remembers this one and shows nothing, however many
 * entries the changelog has: a fresh install looks exactly like an update
 * from a version without What's new, and guessing would open it on every
 * new browser. After an update it shows every entry since the version it
 * last saw, once: the version is remembered as soon as it opens, so leaving
 * without closing it does not show it again. The full changelog is always
 * one press away, and closing it gives focus back to what opened it.
 *
 * The text is the bundle's, never trusted as HTML: it is drawn as text.
 */

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSignal } from 'solid-js';

import { cleanup, fireEvent, mount as mountView, screen, settle } from './harness.js';

/** React's act: run, let the microtasks run, and Solid draw. */
const act = async (run: () => unknown): Promise<void> => { await run(); await settle(); };

import { parseChangelog, entriesSince } from '../src/whatsNew.js';
import { WhatsNew } from '../src/panel/WhatsNew.js';

const CHANGELOG = `# Changelog

## 1.2.0 — 2026-11-10

- The cover shows on every queue row.
- **Followers** are hidden behind their master.

## 1.1.0

Faster start.

## 1.0.0

- First release. <img src=x onerror=alert(1)>
`;

describe('reading the changelog', () => {
  it('splits it into entries, newest first, with their lines', () => {
    const entries = parseChangelog(CHANGELOG);
    expect(entries.map((e) => e.version)).toEqual(['1.2.0', '1.1.0', '1.0.0']);
    expect(entries[0]!.title).toBe('1.2.0 — 2026-11-10');
    expect(entries[0]!.lines).toEqual([
      { kind: 'item', text: 'The cover shows on every queue row.' },
      { kind: 'item', text: 'Followers are hidden behind their master.' },
    ]);
    expect(entries[1]!.lines).toEqual([{ kind: 'text', text: 'Faster start.' }]);
  });

  it('reads the version from the usual headings', () => {
    expect(parseChangelog('## [2.0.0] - 2026-01-01\n\n- x\n')[0]!.version).toBe('2.0.0');
    expect(parseChangelog('## v2.0.0\n\n- x\n')[0]!.version).toBe('2.0.0');
  });

  it('gives what changed since the version last seen, up to the running one', () => {
    const entries = parseChangelog(CHANGELOG);
    expect(entriesSince(entries, '1.0.0', '1.2.0').map((e) => e.version)).toEqual(['1.2.0', '1.1.0']);
    expect(entriesSince(entries, '1.2.0', '1.2.0')).toEqual([]);
    // An unknown last-seen version: only the running one, never the whole history.
    expect(entriesSince(entries, '0.9.0', '1.2.0').map((e) => e.version)).toEqual(['1.2.0']);
  });
});

describe('the What\'s new view', () => {
  const KEY = 'bli-whats-new:demo-app';
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(CHANGELOG, { status: 200 })));
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  const mount = async (version: string): Promise<void> => {
    mountView(() => <WhatsNew appId="demo-app" version={version} />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  };

  it('shows nothing on a first install, and remembers the version', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('## 1.2.0\n\n- First release.\n', { status: 200 })));
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1.2.0');
  });

  it('nothing remembered and a changelog of several entries is a fresh install too: it stays closed', async () => {
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1.2.0');
    // Its control is there all the same.
    expect(screen.getByRole('button', { name: /what's new/i })).toBeTruthy();
  });

  it('remembers the version as soon as it opens: left without closing, it does not open again', async () => {
    localStorage.setItem(KEY, '1.0.0');
    await mount('1.2.0');
    expect(screen.getByRole('dialog', { name: /what's new/i })).toBeTruthy();
    expect(localStorage.getItem(KEY)).toBe('1.2.0');
    cleanup();
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a storage that refuses to write: it opens once this session, not on every start', async () => {
    localStorage.setItem('bli-whats-new:quota-app', '1.0.0');
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('QuotaExceededError'); });
    try {
      mountView(() => <WhatsNew appId="quota-app" version="1.2.0" />);
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.getByRole('dialog', { name: /what's new/i })).toBeTruthy();
      cleanup();
      mountView(() => <WhatsNew appId="quota-app" version="1.2.0" />);
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally { setItem.mockRestore(); }
  });

  it('after an update shows what changed since, once', async () => {
    localStorage.setItem(KEY, '1.0.0');
    await mount('1.2.0');
    const dialog = screen.getByRole('dialog', { name: /what's new/i });
    expect(dialog.textContent).toContain('The cover shows on every queue row.');
    expect(dialog.textContent).toContain('Faster start.');
    expect(dialog.textContent).not.toContain('First release');
    fireEvent.click(screen.getByRole('button', { name: /got it/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(localStorage.getItem(KEY)).toBe('1.2.0');
    cleanup();
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the whole changelog on demand, drawn as text, and gives focus back to its control', async () => {
    localStorage.setItem(KEY, '1.2.0');
    await mount('1.2.0');
    const control = screen.getByRole('button', { name: /what's new/i });
    control.focus();
    fireEvent.click(control);
    const dialog = screen.getByRole('dialog', { name: /what's new/i });
    expect(dialog.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(dialog.querySelector('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /got it/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(control);
  });

  it('keeps a list item wrapped onto the next line as one item', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('## 1.2.0\n\n- First item that\n  wraps here.\n- Second.\n', { status: 200 })));
    localStorage.setItem(KEY, '1.2.0');
    await mount('1.2.0');
    fireEvent.click(screen.getByRole('button', { name: /what's new/i }));
    const items = screen.getByRole('dialog').querySelectorAll('li');
    expect([...items].map((li) => li.textContent)).toEqual(['First item that wraps here.', 'Second.']);
  });

  // Where the changelog is: the bundle names it by its content
  // (changelog.<hash>.md) — the gateway caches an app's files for ten years,
  // so a fixed name would keep the first copy a device read. The gateway
  // publishes it in the app's apps[] entry; the bundle also names it in
  // index.html (<meta name="bli-changelog">) for a gateway that does not.
  const fetchedUrls = (): string[] => (vi.mocked(fetch).mock.calls as unknown[][]).map((call) => String(call[0]));
  const page = (meta?: string): void => {
    document.head.querySelectorAll('meta[name="bli-changelog"]').forEach((m) => m.remove());
    if (meta === undefined) return;
    const tag = document.createElement('meta');
    tag.name = 'bli-changelog';
    tag.content = meta;
    document.head.appendChild(tag);
  };
  afterEach(() => { page(); vi.unstubAllEnvs(); });

  it('reads the changelog the gateway publishes for this app first', async () => {
    page('changelog.0badc0de.md');
    mountView(() => <WhatsNew appId="demo-app" version="1.2.0" published="http://gw/apps/demo-app/changelog.5d1e09ab.md?v=1.2.0" />);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(fetchedUrls()).toEqual(['http://gw/apps/demo-app/changelog.5d1e09ab.md?v=1.2.0']);
  });

  it('else the one the bundle names in index.html, resolved against the page', async () => {
    page('changelog.5d1e09ab.md');
    await mount('1.2.0');
    expect(fetchedUrls()).toEqual([new URL('changelog.5d1e09ab.md', document.baseURI).href]);
  });

  it('waits while the gateway\'s document is still loading (published is null), then reads what it says', async () => {
    page('changelog.0badc0de.md');
    const [published, setPublished] = createSignal<string | null>(null);
    mountView(() => <WhatsNew appId="demo-app" version="1.2.0" published={published()} />);
    await act(async () => { await Promise.resolve(); });
    expect(fetchedUrls()).toEqual([]);
    setPublished('http://gw/apps/demo-app/changelog.5d1e09ab.md?v=1.2.0');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(fetchedUrls()).toEqual(['http://gw/apps/demo-app/changelog.5d1e09ab.md?v=1.2.0']);
  });

  it('in development only, the source CHANGELOG.md, with the version in its URL', async () => {
    await mount('1.2.0-rc.1');
    expect(fetchedUrls()).toEqual(['./CHANGELOG.md?v=1.2.0-rc.1']);
  });

  it('a build with nowhere named fetches nothing and offers nothing: never a fixed name', async () => {
    vi.stubEnv('DEV', false);
    await mount('1.2.0');
    expect(fetchedUrls()).toEqual([]);
    expect(screen.queryByRole('button', { name: /what's new/i })).toBeNull();
  });

  it('says nothing went wrong when the app has no changelog', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
    localStorage.setItem(KEY, '1.0.0');
    await mount('1.2.0');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: /what's new/i })).toBeNull();
  });
});
