/**
 * The panel, over the real primitives and the real live state.
 *
 * Only the socket is a double. The publishing index, the live state, the
 * optimistic engine and the command encoding are all the code that ships —
 * so what these assert is what the gateway would actually receive.
 *
 * The house is a real gateway's document with its identifiers replaced (see
 * `src/demoHouse.ts`), which is why these tests can assume things a synthetic
 * one would not have: a `Halo remote` this panel has never heard of, a product
 * whose commands are spaced and capitalised, and no `specs` table anywhere.
 *
 * The stylesheet tests load the real stylesheet, because jsdom applies none
 * and every layout assertion is otherwise vacuous.
 */

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Panel } from '../src/App.jsx';
import { DOCUMENT, INITIAL, PRODUCT_2, PRODUCT_4 } from '../src/demoHouse.js';
import { cleanup, fireEvent, mount as mountView, mountMock, screen, settle, waitFor, within, type MockBli } from './harness.jsx';

const CSS = readFileSync(path.resolve(import.meta.dirname, '../src/styles.css'), 'utf8');

let mock: MockBli;

function mount(): void {
  mock = mountMock(() => <Panel />);
}

/** The row for a resource, by the name it publishes. */
function row(name: string | RegExp): HTMLElement {
  const head = screen.getByRole('button', { name });
  const found = head.closest('.row');
  if (!found) throw new Error(`no row for ${String(name)}`);
  return found as HTMLElement;
}

/** The demo house is in, with the state the socket carries (the mock seeds it once the link is up). */
async function opened(): Promise<void> {
  await screen.findByText('Demo House');
  await settle();
}

afterEach(cleanup);

describe('the panel', () => {
  it('names the project the gateway published', async () => {
    mount();
    expect(await screen.findByText('Demo House')).toBeTruthy();
  });

  it('prefixes a zone with its area, because this house has two', async () => {
    mount();
    expect(await screen.findByText(/First floor \/ Zona1/)).toBeTruthy();
  });

  it('shows a resource type it has never heard of, with all of its state', async () => {
    // The generic branch is the CONTRACT, not a placeholder. Nothing in this
    // panel knows what a "Halo remote" is; it still gets every declared state
    // and every declared command.
    mount();
    await opened();

    fireEvent.click(screen.getByRole('button', { name: /Beoremote Halo/ }));

    const halo = within(row(/Beoremote Halo/));
    expect(halo.getByText('BATTERY')).toBeTruthy();
    // A vendor extension, prefixed `_` and in no SRT table, is shown too:
    // nothing is trapped behind the abstraction.
    expect(halo.getByText('_BATTERY STATE')).toBeTruthy();
    expect(halo.getByText('SET_ICON')).toBeTruthy();
  });

  it('sends a published command by its verbatim name', async () => {
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /Beovision Theatre/ }));
    mock.clearCommands();

    fireEvent.click(within(row(/Beovision Theatre/)).getByRole('button', { name: 'STANDBY' }));

    // Assert against the WIRE. Asserting that a signal changed proves the
    // component talks to itself.
    mock.assertCommand(PRODUCT_4, 'STANDBY');
  });

  it('draws a command in flight at once on its button, and done only when the product confirms it', async () => {
    // Visual first: the eye answers before the network does. Held here so the
    // in-flight look can be seen; it must clear on the answer, not on a timer.
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /Beovision Theatre/ }));
    const held = mock.deferNextCommand({ command: 'STANDBY' });

    const standby = within(row(/Beovision Theatre/)).getByRole('button', { name: 'STANDBY' });
    fireEvent.click(standby);
    expect(standby.hasAttribute('data-intent')).toBe(true);
    expect(standby.getAttribute('aria-busy')).toBe('true');

    // Acknowledged is not done: STANDBY asks for the input to clear, and
    // until the product says it has, the button is still in flight.
    held.resolve(1);
    await settle();
    expect(standby.hasAttribute('data-intent')).toBe(true);

    mock.pushState(PRODUCT_4, { INPUT: '' });
    expect(standby.hasAttribute('data-intent')).toBe(false);
    expect(standby.hasAttribute('aria-busy')).toBe(false);
  });

  it('a command whose intent already holds is done at the answer, not after the overlay window', async () => {
    // STANDBY asks for INPUT to clear. On a product already in standby no
    // update will ever arrive to confirm it: breathing on would end, half a
    // minute later, in a false "did not change".
    mount();
    await opened();
    mock.pushState(PRODUCT_4, { INPUT: '' });
    fireEvent.click(screen.getByRole('button', { name: /Beovision Theatre/ }));
    const held = mock.deferNextCommand({ command: 'STANDBY' });

    const standby = within(row(/Beovision Theatre/)).getByRole('button', { name: 'STANDBY' });
    fireEvent.click(standby);
    held.resolve(1);
    await settle();
    expect(standby.hasAttribute('data-intent')).toBe(false);
  });

  it('shows a product group through its master: a follower is hidden until it plays something of its own', async () => {
    // The demo house's one product group is hand-made: BeoSound 2 follows
    // the Beovision Theatre. Idle, it is part of the group and not shown.
    mount();
    await opened();
    const follower = (): HTMLElement | null => screen.queryByRole('button', { name: /BeoSound 2/ });
    expect(follower()).toBeNull();
    expect(screen.getByRole('button', { name: /Beovision Theatre/ })).toBeTruthy();

    // Playing its own thing, it is a product in its own right at that moment.
    mock.pushState(PRODUCT_2, { sourceUniqueId: 'radio:1234@products.example' });
    expect(follower()).toBeTruthy();

    // Back with its master: hidden again.
    const origin = String(INITIAL.find((s) => s.address === PRODUCT_4)!.params.MULTIROOM_ORIGIN);
    mock.pushState(PRODUCT_2, { sourceUniqueId: origin });
    expect(follower()).toBeNull();
  });

  it('offers no control for a command whose arguments it cannot supply', async () => {
    // Disabled, not hopeful: a command sent without its argument matches
    // nothing, and `e OK c <msg> 0` is a failure that looks like success.
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /Beovision Theatre/ }));

    const button = within(row(/Beovision Theatre/)).getByRole('button', { name: 'SET_VOLUME' });
    expect(button.hasAttribute('disabled')).toBe(true);
  });
});

describe('a standalone CONTENT_PROVIDER', () => {
  it('is not listed as a resource: a catalogue is not a device', async () => {
    const areas = (DOCUMENT as { areas: { zones: { resources: unknown[] }[] }[] }).areas;
    const withProvider = {
      ...DOCUMENT,
      areas: areas.map((area, i) => i > 0 ? area : {
        ...area,
        zones: area.zones.map((zone, j) => j > 0 ? zone : {
          ...zone,
          resources: [...zone.resources, {
            type: 'CONTENT_PROVIDER', name: 'Spotify catalogue',
            queries: ['SEARCH', 'BROWSE'], configuration: { providerType: 'spotify' },
          }],
        }),
      }),
    };
    mountMock(() => <Panel />, { publishing: withProvider as never, initialState: INITIAL as never });
    await opened();
    expect(screen.queryByRole('button', { name: /Spotify catalogue/ })).toBeNull();
  });
});

describe('browsing content on a RENDERER', () => {
  /**
   * A Sonos-like RENDERER (searches sonos and deezer itself, plays spotify
   * through its SOURCE) and a standalone Spotify CONTENT_PROVIDER in
   * global/global: the SDK's `browseTabs` gives the RENDERER a Spotify tab
   * searched at the provider, and what is found plays on the RENDERER.
   */
  const SONOS = { area: 'Main House', zone: 'Kitchen', type: 'RENDERER', name: 'Kitchen Sonos' };
  const SPOTIFY = { area: 'global', zone: 'global', type: 'CONTENT_PROVIDER', name: 'Spotify' };
  const SONOS_HOUSE = {
    project: 'Sonos House', sn: '1', version: 2,
    areas: [
      { name: 'Main House', zones: [{ name: 'Kitchen', resources: [{
        type: 'RENDERER', name: 'Kitchen Sonos',
        queries: ['SEARCH', 'BROWSE'], commands: ['ADD_ITEM', 'SET_CONTENT_ID', 'PLAY', 'PAUSE'],
        states: ['STATE'], capabilities: ['CONTENT_PROVIDER', 'PLAYER', 'PLAYQUEUE'],
        configuration: { contentProviderTypes: 'sonos,deezer' },
        sources: [{ name: 'Sonos', input: 'sonos', providerTypes: 'sonos,uri,spotify,deezer' }],
      }] }] },
      { name: 'global', zones: [{ name: 'global', special: true, resources: [{
        type: 'CONTENT_PROVIDER', name: 'Spotify',
        queries: ['SEARCH', 'BROWSE', 'CONTENT_DETAILS'], commands: [], states: ['CONNECTION'], capabilities: [],
        configuration: { providerType: 'spotify' },
      }] }] },
    ],
  };

  // jsdom lays nothing out: the results' scroll box gets a viewport of its
  // own, or the virtualized list would have no room for a single row.
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(600);
  });
  afterEach(() => vi.restoreAllMocks());

  async function openSonos(): Promise<HTMLElement> {
    mock = mountMock(() => <Panel />, { publishing: SONOS_HOUSE as never });
    await screen.findByText('Sonos House');
    fireEvent.click(screen.getByRole('button', { name: /Kitchen Sonos/ }));
    return row(/Kitchen Sonos/);
  }

  it('offers the RENDERER\'s own tabs and the standalone Spotify tab, and never lists the provider as a device', async () => {
    const sonos = within(await openSonos());
    expect(sonos.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Sonos', 'Deezer', 'Spotify']);
    expect(screen.queryByRole('button', { name: /^Spotify/ })).toBeNull();
  });

  it('searches Spotify at the provider and plays the result on the RENDERER', async () => {
    const sonos = within(await openSonos());
    mock.answerQuery('SEARCH', {
      providerType: 'spotify', result: 'valid', total: 1,
      items: [{ id: 'spotify:track:1', name: 'Billie Jean', type: 'track', artist: 'Michael Jackson' }],
    });
    fireEvent.click(sonos.getByRole('tab', { name: 'Spotify' }));
    // Solid listens to `input` on a text field.
    fireEvent.input(sonos.getByRole('searchbox'), { target: { value: 'billie' } });
    fireEvent.submit(sonos.getByRole('searchbox').closest('form')!);

    const play = await sonos.findByRole('button', { name: 'Play Billie Jean' });
    const searches = mock.getQueryCalls().filter((call) => call.query === 'SEARCH');
    expect(searches.length).toBeGreaterThan(0);
    for (const search of searches) expect(search.address).toEqual(SPOTIFY);

    mock.clearCommands();
    fireEvent.click(play);
    await settle();
    const played = mock.assertCommand(SONOS, 'ADD_ITEM');
    expect(played.params['PROVIDER_TYPE']).toBe('spotify');
    expect(played.params['ID']).toBe('spotify:track:1');
  });
});

describe('the presentation hints the gateway publishes', () => {
  // The installer ticks them per resource in the admin. Followed by default;
  // an app departs from one only where its author asked (see the README).
  it('a resource marked Confirm asks before any of its commands runs', async () => {
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /new Scene 2/ }));
    mock.clearCommands();

    fireEvent.click(within(row(/new Scene 2/)).getByRole('button', { name: /FIRE/ }));
    expect(mock.getCommands()).toEqual([]);
    const question = screen.getByRole('dialog', { name: /new Scene 2/ });
    fireEvent.click(within(question).getByRole('button', { name: /cancel/i }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mock.getCommands()).toEqual([]);

    fireEvent.click(within(row(/new Scene 2/)).getByRole('button', { name: /FIRE/ }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /^FIRE$/ }));
    mock.assertCommand({ area: 'First floor', zone: 'Zona1', type: 'MACRO', name: 'new Scene 2' }, 'FIRE');
  });

  it('labels no resource "Asks first": the question says so when pressed', async () => {
    mount();
    await opened();
    expect(within(row(/new Scene 2/)).queryByText(/asks first/i)).toBeNull();
    expect(within(row(/new Scene 1/)).queryByText(/asks first/i)).toBeNull();
  });

  it('a resource with no Confirm runs at once', async () => {
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /new Scene 1/ }));
    mock.clearCommands();
    fireEvent.click(within(row(/new Scene 1/)).getByRole('button', { name: /FIRE/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    mock.assertCommand({ area: 'First floor', zone: 'Zona1', type: 'MACRO', name: 'new Scene 1' }, 'FIRE');
  });
});

describe('signing out', () => {
  // Every app has a way out unless its author asked for none: then App stops
  // passing onSignOut, and the README says why.
  async function mountWith(onSignOut?: () => void): Promise<void> {
    mountMock(() => <Panel {...(onSignOut ? { onSignOut } : {})} />);
    await opened();
  }

  it('is a small mark in the app bar, with a name a screen reader can say', async () => {
    await mountWith(() => undefined);
    const mark = screen.getByRole('button', { name: 'Sign out' });
    expect(mark.closest('.appbar')).toBeTruthy();
  });

  it('is absent when the app was asked to have none', async () => {
    await mountWith();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
  });

  it('asks first, and staying keeps the session', async () => {
    const out: string[] = [];
    await mountWith(() => out.push('out'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    const question = screen.getByRole('dialog', { name: 'Sign out' });
    fireEvent.click(within(question).getByRole('button', { name: 'Stay signed in' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(out).toEqual([]);
  });

  it('signs out once confirmed', async () => {
    const out: string[] = [];
    await mountWith(() => out.push('out'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Sign out' }));
    expect(out).toEqual(['out']);
  });
});

describe('dialogs', () => {
  // A modal sheet is position: fixed. Rendered inside a row, it would take
  // the row as its containing block whenever the row animates a transform
  // (.is-pending) and its opacity when stale (.is-stale), and the row's
  // overflow: hidden would clip it. So every modal goes to document.body.
  it('the Confirm question is rendered at the top of the page, not inside its row', async () => {
    mount();
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /new Scene 2/ }));
    fireEvent.click(within(row(/new Scene 2/)).getByRole('button', { name: /FIRE/ }));
    const question = screen.getByRole('dialog', { name: /new Scene 2/ });
    expect(question.parentElement).toBe(document.body);
  });

  it('the sign-out question too', async () => {
    mountMock(() => <Panel onSignOut={() => undefined} />);
    await opened();
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('dialog', { name: 'Sign out' }).parentElement).toBe(document.body);
  });
});

describe('the stylesheet', () => {
  let style: HTMLStyleElement;

  beforeEach(() => {
    style = document.createElement('style');
    style.textContent = CSS;
    document.head.append(style);
  });
  afterEach(() => style.remove());

  it('gives every clamped line a box of its own', async () => {
    mount();
    await opened();

    // `text-overflow: ellipsis` and `overflow: hidden` do NOTHING on an inline
    // box, so the name and the type would run together and out of the column.
    // A rule that is present but does not APPLY is exactly what this catches,
    // which is why it asserts the computed value rather than the CSS text.
    for (const selector of ['.row__name', '.row__type']) {
      const element = document.querySelector(selector);
      expect(element, selector).toBeTruthy();
      expect(`${selector}: ${window.getComputedStyle(element!).display}`)
        .toBe(`${selector}: block`);
    }
  });
});

/** A rule's body, by its exact selector, from the stylesheet as written. */
const ruleOf = (css: string, selector: string): string | undefined => {
  const at = css.indexOf(`${selector} {`);
  return at < 0 ? undefined : css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at));
};
/** The body of a @keyframes, frames included. */
const keyframesOf = (css: string, name: string): string => {
  const at = css.indexOf(`@keyframes ${name}`);
  let depth = 0;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) return css.slice(at, i + 1);
  }
  return '';
};

describe('rendering performance (bli-app:ui, references/performance.md)', () => {
  const ENTRY = readFileSync(path.resolve(import.meta.dirname, '../src/entry.ts'), 'utf8');
  const MAIN = readFileSync(path.resolve(import.meta.dirname, '../src/main.tsx'), 'utf8');
  const HTML = readFileSync(path.resolve(import.meta.dirname, '../index.html'), 'utf8');
  const APP = readFileSync(path.resolve(import.meta.dirname, '../src/App.tsx'), 'utf8');

  it('never lists :focus-visible beside another selector: Chrome 68 drops the whole rule, :hover with it', () => {
    // A selector list is invalid if one selector is; :focus-visible is Chrome 86.
    const lists = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].map((m) => (m[1] ?? '').trim())
      .filter((sel) => sel.includes(':focus-visible') && sel.includes(','));
    expect(lists).toEqual([]);
  });

  it('calls no runtime API Chrome 68 lacks: the panel builds for it, and a TV may open it', () => {
    // build.target lowers syntax, never an API: flatMap (69) throws there.
    const NEWER = /\.(?:flatMap|flat|at|replaceAll|matchAll)\(|Object\.(?:fromEntries|hasOwn)\(|Promise\.allSettled\(|\bstructuredClone\(|\bglobalThis\b|\bqueueMicrotask\(/;
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []);
    const found = walk(path.resolve(import.meta.dirname, '../src'))
      .flatMap((file) => readFileSync(file, 'utf8').split('\n').map((line, i) => [file, i + 1, line] as const))
      // A comment may name them (the entry says what the polyfills add).
      .filter(([, , line]) => !/^\s*(?:\*|\/\*)/.test(line) && NEWER.test(line.replace(/\/\/.*$/, '')))
      .map(([file, n, line]) => `${path.basename(file)}:${n}: ${line.trim()}`);
    expect(found).toEqual([]);
  });

  it('applies the device profile in the entry module, before the first render, so the first paint has the attributes', () => {
    // index.html loads the JSX-free entry; it imports the polyfills first,
    // applies the profile, and only then calls start(), which renders.
    expect(HTML).toMatch(/src="\/src\/entry\.ts"/);
    expect(ENTRY.indexOf("import '@khimo/bli-app/polyfills'")).toBeGreaterThanOrEqual(0);
    expect(ENTRY).toMatch(/import \{ applyDeviceProfile \} from '@khimo\/bli-app\/core'/);
    const profile = ENTRY.indexOf('applyDeviceProfile(document.documentElement)');
    expect(profile).toBeGreaterThan(0);
    expect(profile).toBeLessThan(ENTRY.indexOf('start(document'));
    // main.tsx renders only inside start(): imported, it renders nothing.
    expect(MAIN).toMatch(/export function start\(root: HTMLElement\)[^{]*\{\s*return render\(/);
    expect(MAIN).not.toMatch(/^render\(/m);
  });

  it('waits for the session and the first document behind a skeleton of its own frame, never a spinner', async () => {
    expect(APP).toMatch(/fallback=\{<PanelSkeleton \/>\}/);
    const { PanelSkeleton } = await import('../src/panel/Skeleton.jsx');
    mountView(() => <PanelSkeleton />);
    const skeleton = screen.getByRole('status');
    expect(skeleton.getAttribute('aria-busy')).toBe('true');
    expect(skeleton.getAttribute('aria-label')).toMatch(/loading/i);
    expect(skeleton.querySelector('.appbar')).toBeTruthy();
    expect(skeleton.querySelectorAll('.skeleton__row').length).toBeGreaterThan(2);
    expect(document.querySelector('.spinner')).toBeNull();
  });

  it('draws the same skeleton while the panel itself waits for the document (the wait is bounded)', () => {
    // The mock is never loading, so this is read from the source.
    expect(APP).toMatch(/<Show when=\{!\(bli\.isLoadingIndex\(\) && bli\.index\.areas\.length === 0\)\} fallback=\{<PanelSkeleton \/>\}>/);
  });

  it('offers the Effects setting, which cycles Auto, Full, Reduced and writes data-effects on <html>', async () => {
    mount();
    await opened();
    const effects = screen.getByRole('button', { name: /effects/i });
    const start = document.documentElement.getAttribute('data-effects');
    expect(start).toBe('auto');
    fireEvent.click(effects);
    expect(document.documentElement.getAttribute('data-effects')).toBe('full');
    fireEvent.click(effects);
    expect(document.documentElement.getAttribute('data-effects')).toBe('reduced');
    expect(document.documentElement.getAttribute('data-tier')).toBe('low');
    fireEvent.click(effects);
    expect(document.documentElement.getAttribute('data-effects')).toBe('auto');
  });

  it('breathes the in-flight ring on a ::after\'s opacity: the ring itself is drawn once, never animated', () => {
    expect(ruleOf(CSS, '[data-intent]')).toMatch(/box-shadow/);
    expect(ruleOf(CSS, '[data-intent]')).not.toMatch(/animation/);
    expect(ruleOf(CSS, '[data-intent]::after')).toMatch(/animation: intent/);
    const frames = keyframesOf(CSS, 'intent');
    expect(frames).toMatch(/opacity/);
    expect(frames).not.toMatch(/box-shadow|width|height/);
  });

  it('turns infinite motion off at the low tier and under reduced motion, and keeps the press and the ring', () => {
    for (const selector of ['[data-tier="low"] [data-intent]::after', '[data-motion="reduced"] [data-intent]::after']) {
      expect(ruleOf(CSS, selector), selector).toMatch(/animation: none/);
      expect(ruleOf(CSS, selector), selector).toMatch(/opacity: 1/);
    }
    expect(CSS).toMatch(/\[data-tier="low"\] \.skeleton__block[^{]*\{[^}]*animation: none/);
    expect(CSS).toMatch(/\[data-motion="reduced"\] \.is-pressed \{[^}]*transform: none;[^}]*filter: brightness/);
    expect(CSS).not.toMatch(/\[data-tier="low"\][^{]*\.is-pressed/);
    expect(CSS).not.toMatch(/will-change/);
    // No shorter transitions at low: measured with the TV template's tile CSS
    // (12 presses in turn), 80 ms instead of 140 cost more, not less (Chrome 68
    // paint 4 -> 7-8 ms). Not measured on this CSS; nothing showed it helps.
    expect(CSS).not.toMatch(/\[data-tier="low"\][^{]*\{[^}]*transition-duration/);
  });
});
