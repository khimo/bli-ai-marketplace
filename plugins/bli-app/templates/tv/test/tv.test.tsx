/**
 * The TV panel: driven by a remote, run on LG webOS 5 (Chrome 68).
 *
 * jsdom lays nothing out, so every element measures 0×0 there. The focus tests
 * give elements their rectangles by hand: the picker is geometry, and a test
 * that leaves every element at the origin proves nothing about direction.
 *
 * The panel runs over the SDK's in-process gateway (`mountMock`): the real
 * publishing index, live state and command encoding, only the socket a
 * double — so a command asserted here is what the gateway would receive.
 *
 * The last blocks read the real stylesheet and sources as text and refuse CSS
 * that Chrome 68 does not have. It parses, it looks right in a desktop
 * browser, and on the TV it silently does nothing.
 */

// @vitest-environment jsdom

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { flush, type Accessor } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type { PublishingDocument } from '@khimo/bli-app';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { createTick, Panel } from '../src/App.jsx';
import { DOCUMENT, INITIAL } from '../src/demoHouse.js';
import { createRemoteNavigation, KEY, navigable, pickNext, type Direction, type Rect } from '../src/tv/focus.js';
import { cleanup, fireEvent, mount, mountMock, screen, settle, within, type MockBli } from './harness.jsx';

const here = import.meta.dirname;
const read = (rel: string): string => readFileSync(path.resolve(here, '..', rel), 'utf8');
const CSS = read('src/tv/tv.css');

afterEach(cleanup);

// jsdom has no scrollIntoView; Chrome 68 does (61+).
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  window.focus = () => undefined; // jsdom has none; focus.ts asks for it when framed
});

const box = (left: number, top: number, width = 100, height = 100): Rect =>
  ({ left, top, right: left + width, bottom: top + height });

describe('pickNext', () => {
  //   A  B  C
  //   D     E
  const A = box(0, 0), B = box(200, 0), C = box(400, 0), D = box(0, 200), E = box(400, 200);
  const all = [A, B, C, D, E];
  const next = (from: Rect, dir: Direction) => pickNext(from, all.filter((r) => r !== from), dir);

  it('moves to the nearest element in the direction pressed', () => {
    expect(next(A, 'right')).toBe(B);
    expect(next(B, 'right')).toBe(C);
    expect(next(A, 'down')).toBe(D);
    expect(next(C, 'down')).toBe(E);
    expect(next(E, 'left')).toBe(D);
  });

  it('prefers the element in line over a nearer one off to the side', () => {
    // From B, down: D and E are equally far below and both off-line; neither
    // is "in line", so the closer centre wins — but from A, right goes to B,
    // never to D, which is nearer in straight-line distance than C.
    expect(next(A, 'right')).toBe(B);
    const wide = box(150, 230, 300, 100); // under B, slightly lower than D
    expect(pickNext(B, [D, wide], 'down')).toBe(wide);
  });

  it('stays put at an edge', () => {
    expect(next(A, 'left')).toBeUndefined();
    expect(next(A, 'up')).toBeUndefined();
    expect(next(E, 'right')).toBeUndefined();
  });

  it('takes a diagonal only within reach, never a leap across the screen', () => {
    // A keypad key with nothing below it: the rail far off to the side is
    // not "down" (across 700 > 3 × max(own 100, gap 200)).
    const key = box(0, 0);
    const far = box(800, 300);
    expect(pickNext(key, [far], 'down')).toBeUndefined();
    const near = box(150, 200); // across 50: within reach
    expect(pickNext(key, [far, near], 'down')).toBe(near);
  });

  it('settles a tie in line by the alignment of the centres, not by the order on the page', () => {
    // Down from a wide card onto a row of three: the one under its centre.
    const card = box(0, 0, 600, 100);
    const row = [box(0, 200, 180), box(210, 200, 180), box(420, 200, 180)];
    expect(pickNext(card, row, 'down')).toBe(row[1]);
  });
});

type Laid = Array<[string, Rect, { rest?: [number, number] }?]>;

/**
 * Buttons at the given boxes, under the navigation; `rest` is the size at
 * rest (offsetWidth/Height). The boxes are fixed for the test, so they are
 * a plain argument, not a prop a component would have to track.
 */
function laid(boxes: Laid): () => JSX.Element {
  return () => {
    createRemoteNavigation({});
    return (
      <div>
        {boxes.map(([label, r, extra]) => (
          <button type="button"
                  ref={(el: HTMLButtonElement) => {
                    el.getBoundingClientRect = () => ({ ...r, x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top, toJSON: () => ({}) }) as DOMRect;
                    if (extra?.rest) {
                      Object.defineProperty(el, 'offsetWidth', { configurable: true, value: extra.rest[0] });
                      Object.defineProperty(el, 'offsetHeight', { configurable: true, value: extra.rest[1] });
                    }
                  }}>
            {label}
          </button>
        ))}
      </div>
    );
  };
}

const focusOn = (label: string) => screen.getByRole('button', { name: label }).focus();

describe('moving with the arrows, as a viewer expects', () => {
  it('the opposite arrow undoes the last move', () => {
    // A rail on the left, a tall pane on the right. Right from Two lands on the
    // pane; left from the pane goes back to Two, though Three is nearer.
    mount(laid([
      ['One', box(0, 0)], ['Two', box(0, 150)], ['Three', box(0, 300, 120)],
      ['Pane', box(200, 200, 400, 300)],
    ]));
    focusOn('Two');
    pressKey(KEY.RIGHT);
    expect(document.activeElement?.textContent).toBe('Pane');
    pressKey(KEY.LEFT);
    expect(document.activeElement?.textContent).toBe('Two');
  });

  it('forgets the last move once focus moved some other way (the pointer, the app)', () => {
    mount(laid([
      ['One', box(0, 0)], ['Two', box(0, 150)], ['Three', box(0, 300, 120)],
      ['Pane', box(200, 200, 400, 300)],
    ]));
    focusOn('Two');
    pressKey(KEY.RIGHT);
    focusOn('One');
    focusOn('Pane');
    pressKey(KEY.LEFT);
    expect(document.activeElement?.textContent).toBe('Three'); // the geometry's answer
  });

  it('measures a focus-scaled control at rest, so it does not overlap its neighbours', () => {
    // Two is drawn at scale(1.3): as drawn it reaches over One, as laid out it does not.
    mount(laid([
      ['One', box(0, 0), { rest: [100, 100] }],
      ['Two', { left: 95, top: -15, right: 225, bottom: 115 }, { rest: [100, 100] }],
      ['Three', box(220, 0), { rest: [100, 100] }],
    ]));
    focusOn('Two');
    pressKey(KEY.LEFT);
    expect(document.activeElement?.textContent).toBe('One');
  });

  it('never lands on a control that is not laid out (display: none measures 0×0 at 0,0)', () => {
    mount(laid([['Shown', box(200, 0)], ['Gone', { left: 0, top: 0, right: 0, bottom: 0 }]]));
    focusOn('Shown');
    pressKey(KEY.LEFT);
    expect(document.activeElement?.textContent).toBe('Shown');
  });

  it('leaves a clipped tile at once: only a scrolling box takes up and down first', () => {
    mount(laid([['Tile', box(0, 0)], ['Below', box(0, 200)]]));
    const tile = screen.getByRole('button', { name: 'Tile' });
    // Taller inside than out, as a tile clipping its layers with overflow: hidden is.
    tile.style.overflow = 'hidden';
    let top = 0;
    Object.defineProperty(tile, 'scrollHeight', { value: 300 });
    Object.defineProperty(tile, 'clientHeight', { value: 100 });
    Object.defineProperty(tile, 'scrollTop', { get: () => top, set: (v: number) => { top = v; } });
    tile.focus();
    pressKey(KEY.DOWN);
    expect(document.activeElement?.textContent).toBe('Below');
    expect(tile.scrollTop).toBe(0);
  });
});

const pressKey = (keyCode: number) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { keyCode, key: 'Unidentified' });

/** A row of buttons with real rectangles, under the navigation. `onBack` is read at each Back, as an app's is. */
function Row(props: { onBack?: () => boolean }): JSX.Element {
  createRemoteNavigation({ onBack: () => props.onBack?.() ?? false });
  return (
    <div>
      {['One', 'Two', 'Three'].map((label, i) => (
        <button type="button" data-nav=""
                ref={(el: HTMLButtonElement) => { el.getBoundingClientRect = () => ({ ...box(i * 200, 0), x: i * 200, y: 0, width: 100, height: 100, toJSON: () => ({}) }) as DOMRect; }}>
          {label}
        </button>
      ))}
    </div>
  );
}

const press = (keyCode: number, key = 'Unidentified') =>
  fireEvent.keyDown(document.activeElement ?? document.body, { keyCode, key });

describe('createRemoteNavigation', () => {
  it('focuses something on mount, or the arrows would do nothing', () => {
    mount(() => <Row />);
    expect(document.activeElement?.textContent).toBe('One');
  });

  it('moves focus with the arrows, by keyCode', () => {
    mount(() => <Row />);
    press(KEY.RIGHT);
    expect(document.activeElement?.textContent).toBe('Two');
    press(KEY.RIGHT);
    press(KEY.RIGHT); // the edge: stays
    expect(document.activeElement?.textContent).toBe('Three');
    press(KEY.LEFT);
    expect(document.activeElement?.textContent).toBe('Two');
  });

  it('gives Back to the screen, matched on keyCode 461 because webOS sends key "Unidentified"', () => {
    const onBack = vi.fn(() => true);
    mount(() => <Row onBack={onBack} />);
    const event = new KeyboardEvent('keydown', { keyCode: KEY.BACK, key: 'Unidentified', cancelable: true, bubbles: true } as KeyboardEventInit);
    document.activeElement!.dispatchEvent(event);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(true);
  });

  it('lets Back through when the screen has nothing to close, so the TV can leave the app', () => {
    mount(() => <Row onBack={() => false} />);
    const event = new KeyboardEvent('keydown', { keyCode: KEY.BACK, cancelable: true, bubbles: true } as KeyboardEventInit);
    document.activeElement!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
  });

  it('takes Escape as Back, for development on a desktop', () => {
    const onBack = vi.fn(() => true);
    mount(() => <Row onBack={onBack} />);
    press(27, 'Escape');
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('a change reported once the page is gone does nothing: no "document is not defined" after a test run', () => {
    // A root nobody unmounted still observes the page; the test environment
    // takes `document` away, and a change queued before then is reported after.
    let report: MutationCallback | undefined;
    vi.stubGlobal('MutationObserver', class {
      constructor(callback: MutationCallback) { report = callback; }
      observe(): void {}
      disconnect(): void {}
      takeRecords(): MutationRecord[] { return []; }
    });
    try {
      mount(() => <Row />);
      const page = Object.getOwnPropertyDescriptor(globalThis, 'document')!;
      delete (globalThis as { document?: Document }).document;
      try {
        expect(() => report!([], {} as MutationObserver)).not.toThrow();
      } finally {
        Object.defineProperty(globalThis, 'document', page);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

let mock: MockBli;

/** The panel over the demo house (or a variant of it); the test holds the gateway. */
async function opened(publishing: PublishingDocument = DOCUMENT): Promise<void> {
  mock = mountMock(() => <Panel />, { publishing, initialState: INITIAL as never });
  await screen.findByRole('button', { name: /new Scene 0/ });
  await settle();
}

describe('the TV panel', () => {
  it('shows the house’s scenes and cameras, and focuses the first tile', async () => {
    await opened();
    expect(screen.getByRole('button', { name: /new Scene 0/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /IPC0522E2/ })).toBeTruthy();
    // A hidden macro is not a scene anybody chose to show.
    expect(screen.queryByRole('button', { name: /New Macro on global/ })).toBeNull();
    expect(document.activeElement?.hasAttribute('data-nav')).toBe(true);
  });

  it('runs a scene on OK — the wire, not a signal', async () => {
    await opened();
    const scene = screen.getByRole('button', { name: /new Scene 1/ });
    mock.clearCommands();
    fireEvent.click(scene); // OK on a focused <button> is a click
    mock.assertCommand({ area: 'First floor', zone: 'Zona1', type: 'MACRO', name: 'new Scene 1' }, 'FIRE');
  });

  it('draws a scene in flight the moment OK is pressed, and settles on the gateway’s answer', async () => {
    // Visual first: the tile answers before the network does, and stops
    // breathing on the answer — never on a timer.
    await opened();
    const scene = screen.getByRole('button', { name: /new Scene 1/ });
    const held = mock.deferNextCommand({ command: 'FIRE' });

    fireEvent.click(scene);
    expect(scene.hasAttribute('data-intent')).toBe(true);
    expect(scene.getAttribute('aria-busy')).toBe('true');

    held.resolve(1);
    await settle();
    expect(scene.hasAttribute('data-intent')).toBe(false);
    expect(scene.hasAttribute('aria-busy')).toBe(false);
  });

  it('draws the in-flight look inside the tile, never as the cursor\'s ring, and keeps it still under reduced motion', () => {
    // The outer accent ring is the remote's cursor and belongs to :focus
    // alone: a tile in flight that drew it too would look focused. The cue is
    // inside: a glow at high, a still badge at the low tier.
    const own = /\[data-intent\],\s*\[data-intent\]:focus\s*\{([^}]*)\}/.exec(CSS);
    expect(own, 'the [data-intent] rule').toBeTruthy();
    expect(own![1]).not.toMatch(/box-shadow|animation/);
    // The glow is drawn once; only the ::after's opacity breathes.
    expect(CSS).toMatch(/\[data-intent\]::after\s*\{[^}]*animation: intent/);
    const frames = CSS.slice(CSS.indexOf('@keyframes intent'), CSS.indexOf('}\n}', CSS.indexOf('@keyframes intent')) + 3);
    expect(frames).toMatch(/opacity/);
    expect(frames).not.toMatch(/box-shadow/);
    // At the low tier, and under reduced motion at any tier: a still badge
    // in the corner. Held still, the blurred glow is rastered again at every
    // focus move; the badge measured the cheapest still cue in Chromium and
    // no costlier than any other in Chrome 68. Chrome 68 has no
    // prefers-reduced-motion: the attribute is the switch there, and the
    // media query carries the same badge.
    const badge = /\[data-tier="low"\] \[data-intent\]::after,\s*\[data-motion="reduced"\] \[data-intent\]::after \{([^}]*)\}/.exec(CSS);
    expect(badge, 'one badge rule for the low tier and reduced motion').toBeTruthy();
    const media = CSS.slice(CSS.indexOf('@media (prefers-reduced-motion: reduce) {', CSS.indexOf('@keyframes intent')));
    const inMedia = /^@media[^{]*\{(?:\s*\/\*[\s\S]*?\*\/)?\s*\[data-intent\]::after\s*\{([^}]*)\}/.exec(media);
    for (const [where, body] of [['tier/attribute', badge![1]!], ['media query', inMedia![1]!]] as const) {
      expect(body, where).toMatch(/border-radius:\s*50%/);
      expect(body, where).toMatch(/background:\s*var\(--accent\)/);
      expect(body, where).toMatch(/box-shadow:\s*none/);
      expect(body, where).toMatch(/animation:\s*none/);
      expect(body, where).toMatch(/opacity:\s*1/);
      // Measured: its own layer gained nothing, so it keeps none.
      expect(body, where).not.toMatch(/will-change/);
    }
    expect(CSS.slice(CSS.indexOf(badge![0]) + badge![0].length)).not.toMatch(/\[data-intent\]::after\s*\{[^}]*content:\s*none/);
    // No "shorter transitions" at low: measured, it cost paint on Chrome 68.
    expect(CSS).not.toMatch(/\[data-tier="low"\][^{]*\{[^}]*transition-duration/);
    // The badge's corner is kept clear of the name.
    expect(CSS).toMatch(/\.tile__name \{[^}]*padding-right: 2vmin/);
  });

  it('reduced motion moves nothing on focus, the session\'s buttons included: the ring alone', () => {
    // "Opacity fades only": the focus scale is a movement. The session's
    // buttons scale by rules of their own, as specific as these: they are
    // named too. Chrome 68 has no prefers-reduced-motion, so data-motion is
    // the switch there.
    const media = CSS.indexOf('@media (prefers-reduced-motion: reduce) {', CSS.indexOf('@keyframes intent'));
    const block = CSS.slice(media, CSS.indexOf('\n}\n', media));
    for (const sel of ['[data-nav]:focus', '.session__primary:focus', '.session__secondary:focus', '.session__toggle:focus']) {
      const esc = sel.replace(/[[\].]/g, '\\$&');
      expect(block, `${sel} in the media query`).toMatch(new RegExp(`${esc}[^{]*\\{[^}]*transform:\\s*none`));
      expect(CSS, `${sel} under data-motion`).toMatch(new RegExp(`\\[data-motion="reduced"\\] ${esc}[^{]*\\{[^}]*transform:\\s*none`));
    }
  });

  it('changes a colour at once: a colour transition repaints every frame it runs', () => {
    // Measured: a 150 ms background transition on focus cost 2-3x the
    // raster of an instant change, about as much as 600 ms.
    const transitions = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1]);
    for (const t of transitions) expect(t).not.toMatch(/\b(?:background|color|border-color|background-color)\s+\d/);
    // Where a smooth change matters (the switch's track, beside its sliding
    // knob) the colour cross-fades: drawn once on a ::before, its opacity
    // transitioned. Measured close to an instant change, about half a
    // colour transition's raster (Chromium 49-63 ms against 94-127).
    expect(CSS).toMatch(/\.session__toggle-mark::before \{[^}]*background: var\(--accent\);[^}]*opacity: 0;[^}]*transition: opacity 160ms/);
    expect(CSS).toMatch(/\.session__toggle\[aria-checked="true"\] \.session__toggle-mark::before \{ opacity: 1; \}/);
    expect(CSS).not.toMatch(/\.session__toggle\[aria-checked="true"\] \.session__toggle-mark \{[^}]*background/);
    for (const scope of ['[data-motion="reduced"] ', '  ']) expect(CSS).toContain(`${scope}.session__toggle-mark::before,`);
  });

  it('a scene that did not run stops breathing and logs why, with no label on the tile', async () => {
    await opened();
    const scene = screen.getByRole('button', { name: /new Scene 1/ });
    const held = mock.deferNextCommand({ command: 'FIRE' });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    fireEvent.click(scene);
    held.resolve(0); // e OK c … 0: nothing happened
    await settle();
    const logged = warn.mock.calls.map((c) => c.join(' '));
    warn.mockRestore();
    expect(scene.hasAttribute('data-intent')).toBe(false);
    expect(within(scene).queryByText(/did not run/i)).toBeNull();
    expect(scene.querySelector('.tile__note')).toBeNull();
    expect(logged).toEqual([expect.stringMatching(/^\[bli\] new Scene 1 \(.+\): FIRE failed: .+/)]);
  });

  it('opens a camera full screen on OK, and Back closes it', async () => {
    await opened();
    const tile = screen.getByRole('button', { name: /IPC0522E2/ });
    tile.focus(); // OK lands on the focused tile, as with a remote
    fireEvent.click(tile);
    const view = screen.getByRole('dialog', { name: /IPC0522E2/ });
    // Watched live: MJPEG at once, HLS when it streams (src/media/LiveCamera).
    expect(view.querySelector('[data-live-mode="mjpeg"] img')!.getAttribute('src')).toMatch(/\/mjpeg$/);
    await settle(); // the refocus runs from a MutationObserver

    // Focus moves into the view, and the tiles behind it are out of reach.
    expect(document.activeElement?.textContent?.trim()).toBe('Close');
    press(KEY.LEFT);
    press(KEY.UP);
    expect(document.activeElement?.textContent?.trim()).toBe('Close');

    press(KEY.BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    // …and returns to the tile that opened it, not to the first tile.
    await settle();
    expect(document.activeElement?.textContent).toMatch(/IPC0522E2/);
  });
});

/** A mutable copy of the demo house's document, as far as these variants reach into it. */
type Editable = {
  areas: Array<{ name: string; zones: Array<{ name: string; resources: Array<Record<string, unknown>> } & Record<string, unknown>> }>;
};

/**
 * The demo house with `edit` applied to a copy: the installer's ticks on a
 * scene, or a scene in another room. Kept here, not in a file of its own:
 * the TV overlay places a fixed list of files, and a helper beside this
 * test would never reach an app.
 */
function houseWith(edit: (doc: Editable) => void): PublishingDocument {
  const doc = structuredClone(DOCUMENT) as unknown as Editable;
  edit(doc);
  return doc as unknown as PublishingDocument;
}

/** The zone `area / zone`, made (empty) when the house has none. */
function zoneIn(doc: Editable, area: string, zone: string): Editable['areas'][number]['zones'][number] {
  const a = doc.areas.find((x) => x.name === area)!;
  let z = a.zones.find((x) => x.name === zone);
  if (!z) {
    z = { id: 1900 + a.zones.length, name: zone, icon: 'room', special: false, forbidden: false, unassignedResourcesContainer: false, resources: [], systems: [] };
    a.zones.push(z);
  }
  return z;
}

const macro = (id: number, name: string, hints: Record<string, boolean>): Record<string, unknown> =>
  ({ id, type: 'MACRO', name, timer: false, user: true, hide: false, hints, commands: ['FIRE', 'COLLAPSE', 'CANCEL'] });

/** A shelf of the main screen, by its heading. */
function shelf(title: string): HTMLElement {
  const heading = screen.getByRole('heading', { name: title });
  return heading.closest('section')!;
}

describe('the presentation hints the gateway publishes', () => {
  // Followed by default; an app departs from one only on its author's
  // written word, recorded in the README.
  const SCENE = (name: string) => ({ area: 'First floor', zone: 'Zona1', type: 'MACRO', name });

  it('a scene marked Confirm asks first; Back cancels; OK on Run runs it', async () => {
    await opened();
    const scene = screen.getByRole('button', { name: /new Scene 2/ });
    // The tile says nothing of it: the question does, when pressed (no label that only announces a dialog).
    expect(scene.textContent).not.toMatch(/asks first/i);
    mock.clearCommands();
    fireEvent.click(scene);
    expect(mock.getCommands()).toEqual([]);
    expect(screen.getByRole('dialog', { name: /new Scene 2/ })).toBeTruthy();
    await settle();
    press(KEY.BACK);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mock.getCommands()).toEqual([]);

    fireEvent.click(scene);
    fireEvent.click(screen.getByRole('button', { name: /^Run$/ }));
    mock.assertCommand(SCENE('new Scene 2'), 'FIRE');
  });

  it('the question is rendered at the top of the page, so no tile or row can clip or cover it', async () => {
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /new Scene 2/ }));
    expect(screen.getByRole('dialog', { name: /new Scene 2/ }).parentElement).toBe(document.body);
  });

  it('a scene without Confirm runs at once, and does not say it asks', async () => {
    await opened();
    const scene = screen.getByRole('button', { name: /new Scene 0/ });
    expect(scene.textContent).not.toMatch(/asks first/i);
    mock.clearCommands();
    fireEvent.click(scene);
    expect(screen.queryByRole('dialog')).toBeNull();
    mock.assertCommand(SCENE('new Scene 0'), 'FIRE');
  });

  it('a scene taken off the scenes view is not on the shelf', async () => {
    await opened();
    // On the Scenes shelf, that is: it is On camera view too, so it is over
    // its camera's still on the Cameras shelf.
    expect(within(shelf('Scenes')).queryByRole('button', { name: /new Scene 3/ })).toBeNull();
    expect(within(shelf('Scenes')).getByRole('button', { name: /new Scene 0/ })).toBeTruthy();
  });

  it('a Compact scene is drawn compact', async () => {
    await opened();
    expect(screen.getByRole('button', { name: /new Scene 1/ }).className).toMatch(/tile--compact/);
    expect(screen.getByRole('button', { name: /new Scene 0/ }).className).not.toMatch(/tile--compact/);
  });

  it('a scene marked On camera view is a bubble over the camera of its room, run where it is', async () => {
    // new Scene 3 is On camera view in First floor / Zona1, the room of
    // IPC0522E2: the gate over its camera.
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /IPC0522E2/ }));
    const view = screen.getByRole('dialog', { name: /IPC0522E2/ });
    const scene = within(view).getByRole('button', { name: /new Scene 3/ });
    expect(scene.classList.contains('viewer__bubble')).toBe(true);
    expect(scene.closest('.viewer__bubbles')).toBeTruthy();
    // Over the picture, inside the view: not a shelf tile behind it.
    expect(view.contains(scene.closest('.viewer__bubbles'))).toBe(true);
    mock.clearCommands();
    fireEvent.click(scene);
    mock.assertCommand(SCENE('new Scene 3'), 'FIRE');
    // The view stays open: the viewer runs the gate and watches it move.
    expect(screen.getByRole('dialog', { name: /IPC0522E2/ })).toBeTruthy();
  });

  it('a bubble over the camera still honours Confirm: it asks, Back closes only the question, Run runs it', async () => {
    await opened(houseWith((doc) => {
      const scene = zoneIn(doc, 'First floor', 'Zona1').resources.find((r) => r.name === 'new Scene 3')!;
      scene.hints = { cam: true, notOnScenesView: true, confirm: true };
    }));
    fireEvent.click(screen.getByRole('button', { name: /IPC0522E2/ }));
    await settle();
    const view = screen.getByRole('dialog', { name: /IPC0522E2/ });
    const scene = within(view).getByRole('button', { name: /new Scene 3/ });
    expect(scene.textContent).not.toMatch(/asks first/i);
    mock.clearCommands();
    // OK on the focused bubble, as the remote does it.
    scene.focus();
    fireEvent.click(scene);
    expect(mock.getCommands()).toEqual([]);
    // At the top of the page, over the camera view: the view's own layer
    // cannot clip or cover it.
    const question = screen.getByRole('dialog', { name: /Run new Scene 3/ });
    expect(question.parentElement).toBe(document.body);
    await settle();
    press(KEY.BACK);
    expect(screen.queryByRole('dialog', { name: /Run new Scene 3/ })).toBeNull();
    expect(screen.getByRole('dialog', { name: /IPC0522E2/ })).toBeTruthy();
    expect(mock.getCommands()).toEqual([]);
    // Focus goes back to the bubble that asked: a dialog closed over another
    // one returns focus as the last one does, never to the view's default.
    await settle();
    expect(document.activeElement).toBe(scene);

    fireEvent.click(scene);
    fireEvent.click(screen.getByRole('button', { name: /^Run$/ }));
    mock.assertCommand(SCENE('new Scene 3'), 'FIRE');
  });

  it('a scene marked On camera view in another room is not over this camera', async () => {
    // Same area, another zone (an area-only match would take it), and a
    // zone of the same name in another area (a zone-only match would).
    await opened(houseWith((doc) => {
      zoneIn(doc, 'First floor', 'Zona2').resources.push(macro(1901, 'Garage gate', { cam: true }));
      zoneIn(doc, 'global', 'Zona1').resources.push(macro(1902, 'Porch gate', { cam: true }));
    }));
    // Both are published and shown — on the scenes shelf, which they did
    // not leave — so their absence over the camera is the room's doing.
    expect(screen.getByRole('button', { name: /Garage gate/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Porch gate/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /IPC0522E2/ }));
    const view = screen.getByRole('dialog', { name: /IPC0522E2/ });
    expect(within(view).getByRole('button', { name: /new Scene 3/ })).toBeTruthy();
    expect(within(view).queryByRole('button', { name: /Garage gate/ })).toBeNull();
    expect(within(view).queryByRole('button', { name: /Porch gate/ })).toBeNull();
  });
});

/*
 * The camera's zone with something of every kind put "On camera view"
 * (hints.cam), as an installer ticks it in the admin. The captured house has
 * no light, shade, GPIO or BUTTON, so they are added here with what a driver
 * publishes for each SRT: its commands and its states.
 */
const ZONA1 = { area: 'First floor', zone: 'Zona1' } as const;
const at = (type: string, name: string) => ({ ...ZONA1, type, name });

let nextId = 1950;
const published = (type: string, name: string, commands: string[], states: string[], hints: Record<string, boolean>, extra: Record<string, unknown> = {}): Record<string, unknown> =>
  ({ id: nextId++, type, name, hide: false, hints, commands, states, queries: [], events: [], capabilities: [], configuration: {}, ...extra });

const dimmer = (name: string, hints: Record<string, boolean>, extra?: Record<string, unknown>) => published('DIMMER', name, ['SET'], ['LEVEL', 'ONLINE'], hints, extra);
const shade = (name: string, hints: Record<string, boolean>) => published('SHADE', name, ['RAISE', 'LOWER', 'STOP', 'SET'], ['LEVEL', 'ONLINE'], hints);
const gpio = (name: string, hints: Record<string, boolean>) => published('GPIO', name, ['SET', 'TOGGLE', 'PULSE'], ['STATE'], hints);

/**
 * In Zona1, after what is captured there (new Scene 3 is already On camera
 * view): one of each kind with `cam`, and what must stay off the camera — a
 * thermostat (no control small enough), a hidden light, a light without
 * `cam`, and a second camera with `cam` (a camera is not a bubble; it
 * offers the same bubbles, the hint being the zone's). In another zone, with
 * no camera: a shade with `cam`, which must appear nowhere.
 */
const CAM_HOUSE = (more: (doc: Editable) => void = () => undefined) => houseWith((doc) => {
  const zona1 = zoneIn(doc, 'First floor', 'Zona1');
  const camera = zona1.resources.find((r) => r.name === 'IPC0522E2')!;
  zona1.resources.push(
    dimmer('Gate light', { cam: true }),
    shade('Garage blind', { cam: true }),
    gpio('Garden pump', { cam: true }),
    gpio('Porch lamp', { cam: true, onDimmerView: true }),
    gpio('Awning', { cam: true, onShadeView: true }),
    published('BUTTON', 'Doorbell scene', ['PRESS'], [], { cam: true }),
    published('THERMOSTAT_1SP', 'Hall climate', ['SET SETPOINT', 'SET MODE'], ['TEMPERATURE', 'SETPOINT', 'MODE'], { cam: true }),
    dimmer('Hidden light', { cam: true }, { hide: true }),
    dimmer('Desk lamp', {}),
    { ...structuredClone(camera), id: String(nextId++), name: 'Gate camera', hints: { cam: true } },
  );
  zoneIn(doc, 'First floor', 'Workshop').resources.push(shade('Workshop blind', { cam: true }));
  more(doc);
});

/** Open a camera full screen; its view. */
async function view(camera = 'IPC0522E2'): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(camera) }));
  await settle();
  return screen.getByRole('dialog', { name: new RegExp(camera) });
}

/** The names on a strip of bubbles, in order. */
const strip = (root: ParentNode): string[] =>
  [...root.querySelectorAll('.viewer__bubbles .viewer__bubble')].map((b) => b.querySelector('.tile__name')!.textContent!.trim());

/** The bubble (a button, or a shade's group) for a resource, by name, inside `root`. */
const bubble = (root: HTMLElement, name: string): HTMLElement =>
  [...root.querySelectorAll<HTMLElement>('.viewer__bubble')].find((b) => b.querySelector('.tile__name')?.textContent?.trim() === name)!;

describe('what the installer put On camera view, operated in place', () => {
  it('offers every resource of the camera\'s zone marked On camera view, in published order — cameras, hidden ones and the unmarked aside', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    expect(strip(live)).toEqual(['new Scene 3', 'Gate light', 'Garage blind', 'Garden pump', 'Porch lamp', 'Awning', 'Doorbell scene']);
    // The zone without a camera: its shade is nowhere, on the page or in any view.
    expect(screen.queryByText('Workshop blind')).toBeNull();
  });

  it('a type with no control small enough for a camera is left out, never fired as a scene', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    expect(within(live).queryByText(/Hall climate/)).toBeNull();
    mock.clearCommands();
    for (const button of within(live).getAllByRole('button')) if (!/Close/.test(button.textContent ?? '')) fireEvent.click(button);
    await settle();
    expect(mock.getCommands().filter((c) => c.address.includes('THERMOSTAT'))).toEqual([]);
  });

  it('each is drawn as the control its type and hints call for, never by its name', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    const control = (name: string) => bubble(live, name).getAttribute('data-control');
    expect(['new Scene 3', 'Gate light', 'Garage blind', 'Garden pump', 'Porch lamp', 'Awning', 'Doorbell scene'].map((n) => [n, control(n)])).toEqual([
      ['new Scene 3', 'scene'], ['Gate light', 'light'], ['Garage blind', 'shade'], ['Garden pump', 'switch'],
      // A GPIO on the dimmer view is a light; on the shade view, a shade.
      ['Porch lamp', 'light'], ['Awning', 'shade'], ['Doorbell scene', 'scene'],
    ]);
    // Every control is a real button the remote lands on.
    for (const el of live.querySelectorAll('.viewer__bubbles button')) expect(el.hasAttribute('data-nav'), el.outerHTML.slice(0, 80)).toBe(true);
  });

  it('a light shows its level, and OK switches it: in flight until the light reports it', async () => {
    await opened(CAM_HOUSE());
    mock.pushState(at('DIMMER', 'Gate light'), { LEVEL: '30' });
    const live = await view();
    const light = bubble(live, 'Gate light');
    expect(light.tagName).toBe('BUTTON');
    expect(light.textContent).toMatch(/30\s*%/);
    expect(light.getAttribute('aria-pressed')).toBe('true');
    mock.clearCommands();
    fireEvent.click(light);
    mock.assertCommand(at('DIMMER', 'Gate light'), 'SET', { LEVEL: 0 });
    expect(light.hasAttribute('data-intent')).toBe(true);
    expect(light.getAttribute('aria-busy')).toBe('true');
    await settle();
    expect(light.hasAttribute('data-intent')).toBe(true); // acknowledged is not done
    mock.pushState(at('DIMMER', 'Gate light'), { LEVEL: '0' });
    expect(light.hasAttribute('data-intent')).toBe(false);
    expect(light.getAttribute('aria-pressed')).toBe('false');
    // Off, OK turns it on: to the top of its range.
    mock.clearCommands();
    fireEvent.click(light);
    mock.assertCommand(at('DIMMER', 'Gate light'), 'SET', { LEVEL: 100 });
  });

  it('a shade opens, stops and closes with what it declares; a stop is done when the gateway takes it', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    const group = bubble(live, 'Garage blind');
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Garage blind', 'Stop Garage blind', 'Close Garage blind']);
    for (const [label, command] of [['Open', 'RAISE'], ['Stop', 'STOP'], ['Close', 'LOWER']] as const) {
      mock.clearCommands();
      fireEvent.click(within(group).getByRole('button', { name: `${label} Garage blind` }));
      mock.assertCommand(at('SHADE', 'Garage blind'), command);
    }
    // STOP reports no state a shade has: in flight from the press, done at the answer.
    const stop = within(group).getByRole('button', { name: 'Stop Garage blind' });
    const held = mock.deferNextCommand({ command: 'STOP' });
    fireEvent.click(stop);
    expect(stop.hasAttribute('data-intent')).toBe(true);
    held.resolve(1);
    await settle();
    expect(stop.hasAttribute('data-intent')).toBe(false);
  });

  it('a GPIO is an on/off switch; on the dimmer view a light, on the shade view a shade that opens on and closes off', async () => {
    await opened(CAM_HOUSE());
    mock.pushState(at('GPIO', 'Garden pump'), { STATE: '0' });
    mock.pushState(at('GPIO', 'Porch lamp'), { STATE: '1' });
    const live = await view();
    const pump = bubble(live, 'Garden pump');
    expect(pump.getAttribute('aria-pressed')).toBe('false');
    mock.clearCommands();
    fireEvent.click(pump);
    const sent = mock.assertCommand(at('GPIO', 'Garden pump'), 'SET');
    expect(['1', 'true']).toContain(sent.params['VALUE']);
    expect(pump.hasAttribute('data-intent')).toBe(true);
    mock.pushState(at('GPIO', 'Garden pump'), { STATE: '1' });
    expect(pump.hasAttribute('data-intent')).toBe(false);
    expect(pump.getAttribute('aria-pressed')).toBe('true');

    mock.clearCommands();
    fireEvent.click(bubble(live, 'Porch lamp'));
    expect(['0', 'false']).toContain(mock.assertCommand(at('GPIO', 'Porch lamp'), 'SET').params['VALUE']);

    const awning = bubble(live, 'Awning');
    // A GPIO has no stop: open and close only.
    expect(within(awning).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Open Awning', 'Close Awning']);
    mock.clearCommands();
    fireEvent.click(within(awning).getByRole('button', { name: 'Open Awning' }));
    expect(['1', 'true']).toContain(mock.assertCommand(at('GPIO', 'Awning'), 'SET').params['VALUE']);
    mock.clearCommands();
    fireEvent.click(within(awning).getByRole('button', { name: 'Close Awning' }));
    expect(['0', 'false']).toContain(mock.assertCommand(at('GPIO', 'Awning'), 'SET').params['VALUE']);
  });

  it('a BUTTON runs as a scene, with the command it declares', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    mock.clearCommands();
    fireEvent.click(bubble(live, 'Doorbell scene'));
    mock.assertCommand(at('BUTTON', 'Doorbell scene'), 'PRESS');
    expect(mock.getCommands().map((c) => c.command)).toEqual(['PRESS']);
  });

  it('Confirm holds for a light or a shade as for a scene: it asks, and only Yes sends', async () => {
    await opened(CAM_HOUSE((doc) => {
      zoneIn(doc, 'First floor', 'Zona1').resources.find((r) => r.name === 'Garage blind')!.hints = { cam: true, confirm: true };
    }));
    const live = await view();
    mock.clearCommands();
    fireEvent.click(within(bubble(live, 'Garage blind')).getByRole('button', { name: 'Close Garage blind' }));
    expect(mock.getCommands()).toEqual([]);
    const question = screen.getByRole('dialog', { name: 'Close Garage blind?' });
    expect(question.parentElement).toBe(document.body);
    fireEvent.click(within(question).getByRole('button', { name: /^Close$/ }));
    mock.assertCommand(at('SHADE', 'Garage blind'), 'LOWER');
  });

  it('stands above each still on the Cameras shelf too: beside the still\'s button, never inside it, and the same for every camera of the zone', async () => {
    await opened(CAM_HOUSE());
    const cameras = shelf('Cameras');
    for (const name of ['IPC0522E2', 'Gate camera']) {
      const still = within(cameras).getByRole('button', { name: new RegExp(name) });
      expect(still.querySelector('.viewer__bubble'), name).toBeNull();
      const cell = still.parentElement!;
      expect(cell.querySelector('.viewer__bubbles'), name).toBeTruthy();
      expect(strip(cell), name).toEqual(['new Scene 3', 'Gate light', 'Garage blind', 'Garden pump', 'Porch lamp', 'Awning', 'Doorbell scene']);
    }
    // Operated there as in the view.
    const first = within(cameras).getByRole('button', { name: /IPC0522E2/ }).parentElement!;
    mock.clearCommands();
    fireEvent.click(bubble(first, 'new Scene 3'));
    mock.assertCommand(at('MACRO', 'new Scene 3'), 'FIRE');
  });

  it('nothing to offer: no strip, on the shelf or over the picture', async () => {
    await opened(houseWith((doc) => {
      zoneIn(doc, 'First floor', 'Zona1').resources.find((r) => r.name === 'new Scene 3')!.hints = { notOnScenesView: true };
    }));
    expect(shelf('Cameras').querySelector('.viewer__bubbles')).toBeNull();
    const live = await view();
    expect(live.querySelector('.viewer__bubbles')).toBeNull();
  });

  it('Close holds the remote first, and the arrows reach every bubble from it', async () => {
    await opened(CAM_HOUSE());
    const live = await view();
    const close = within(live).getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
    // jsdom lays nothing out: the bubbles along the top, Close at the foot.
    const controls = navigable(live).filter((el) => el !== close);
    controls.forEach((el, i) => {
      el.getBoundingClientRect = () => ({ left: i * 150, right: i * 150 + 100, top: 0, bottom: 80, x: i * 150, y: 0, width: 100, height: 80, toJSON: () => ({}) }) as DOMRect;
    });
    close.getBoundingClientRect = () => ({ left: 0, right: 100, top: 600, bottom: 680, x: 0, y: 600, width: 100, height: 80, toJSON: () => ({}) }) as DOMRect;
    press(KEY.UP);
    const reached = [document.activeElement];
    for (let i = 1; i < controls.length; i++) {
      press(KEY.RIGHT);
      reached.push(document.activeElement);
    }
    expect(reached).toEqual(controls);
    // Every control of every bubble: Scene 3, the light, three shade moves, the pump, the lamp, two awning moves, the button.
    expect(controls).toHaveLength(10);
  });
});

describe('the stylesheet, for Chrome 68', () => {
  const rules = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));

  const LACKS = [
    [/:focus-visible/, ':focus-visible is Chrome 86 — use :focus'],
    // The property only: the max-aspect-ratio media feature is much older.
    [/(^|[\s;{])aspect-ratio\s*:/, 'aspect-ratio is Chrome 88'],
    [/\b(clamp|min|max)\(/, 'clamp()/min()/max() are Chrome 79'],
    [/:(is|where|has)\(/, ':is()/:where()/:has() are Chrome 88+'],
    [/(^|[\s;{])inset\s*:/, 'inset is Chrome 87'],
  ] as const;
  const lacking = (css: string) => LACKS.filter(([pattern]) => pattern.test(css)).map(([, why]) => why);

  it('uses nothing Chrome 68 lacks', () => {
    expect(lacking(CSS.replace(/\/\*[\s\S]*?\*\//g, ''))).toEqual([]);
  });

  it('refuses the aspect-ratio property, not the max-aspect-ratio media feature Chrome 68 has', () => {
    expect(lacking('@media (max-aspect-ratio: 4/3) { .tile { height: 30vmin; } }')).toEqual([]);
    expect(lacking('@media (min-aspect-ratio:16/9){.a{color:red}}')).toEqual([]);
    expect(lacking('.tile { aspect-ratio: 16 / 9; }')).toEqual(['aspect-ratio is Chrome 88']);
    expect(lacking('.tile{width:1px;aspect-ratio:1}')).toEqual(['aspect-ratio is Chrome 88']);
  });

  it('sizes by vmin, so a box and what it holds scale together at every window shape', () => {
    // A box in vw holding content in vh holds only on 16:9: a TV app is
    // installable on computers and phones too, and in a 1215×1190 window
    // the sign-in fields stuck out past the card. vmin is vh on 16:9, so
    // the TV is unchanged; a box is capped at 100% of where it sits.
    const offenders: string[] = [];
    for (const { selector, body } of rules) {
      for (const decl of body.split(';')) {
        if (!/\d(vw|vh)\b/.test(decl)) continue;
        if (/^\s*max-width\s*:\s*[\d.]+vw\s*$/.test(decl)) continue;
        offenders.push(`${selector} {${decl.trim()}}`);
      }
    }
    expect(offenders, 'size in vmin; only max-width may be in vw').toEqual([]);
    // A box: a width that can reach a narrow window's edge (an icon cannot).
    const sized = rules.filter((r) => Number(/(?:^|;)\s*width\s*:\s*([\d.]+)vmin/.exec(r.body)?.[1] ?? 0) >= 20);
    expect(sized.length).toBeGreaterThan(0);
    // Capped by its own rule or by the rule it modifies (.x--wide on .x).
    const capped = (selector: string): boolean => rules.some((r) => r.selector === selector && /max-width\s*:\s*(100%|[\d.]+vw)/.test(r.body))
      || (/--/.test(selector) && capped(selector.replace(/--[\w-]+$/, '')));
    for (const { selector } of sized) expect(`${selector}: ${capped(selector) ? 'capped' : 'not capped'}`).toBe(`${selector}: capped`);
  });

  it('puts gap only on grids — flexbox gap is Chrome 84', () => {
    expect(rules.length).toBeGreaterThan(5);
    for (const { selector, body } of rules) {
      if (/(^|[\s;])(row-|column-)?gap\s*:/.test(body)) {
        expect(`${selector}: ${/display\s*:\s*grid/.test(body) ? 'grid' : 'not a grid'}`).toBe(`${selector}: grid`);
      }
    }
  });

  it('never makes a <button> a grid or flex container — before Chrome 83 a button cannot be one', () => {
    // Chrome 68 lays a button's children out inline whatever its display
    // says, so the grid or flex box silently does nothing there. Put an inner
    // <span> in the button and lay that out instead.
    const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? sources(path.join(dir, e.name)) : /\.tsx$/.test(e.name) ? [path.join(dir, e.name)] : []);
    const buttonClasses = new Set<string>();
    for (const file of sources(path.resolve(here, '../src'))) {
      // Solid writes a class as a string or as an array of names and
      // `{ name: condition }` objects (SceneTile's tile--compact,
      // viewer__bubble): every quoted name in either is a class the button
      // can carry.
      for (const tag of readFileSync(file, 'utf8').matchAll(/<button\b[^>]*?\bclass=(?:"([^"]+)"|\{\[([^\]]*)\]\})/g)) {
        for (const name of tag[1]?.split(/\s+/) ?? []) buttonClasses.add(name);
        for (const quoted of (tag[2] ?? '').matchAll(/'([\w-]+)'/g)) buttonClasses.add(quoted[1]!);
      }
    }
    // The array form is read, or a bubble laid out as flex would pass.
    expect([...buttonClasses]).toEqual(expect.arrayContaining(['tile', 'session__primary', 'tile--compact', 'viewer__bubble']));
    const offenders = rules.filter(({ selector, body }) => {
      if (!/display\s*:\s*(inline-)?(grid|flex)\b/.test(body)) return false;
      // The element a rule lays out is the last compound of each selector.
      return selector.split(',').some((one) => {
        const last = one.trim().split(/[\s>+~]+/).pop() ?? '';
        if (/^button\b/.test(last)) return true;
        return [...last.matchAll(/\.([\w-]+)/g)].some((m) => buttonClasses.has(m[1]!));
      });
    }).map((r) => r.selector);
    expect(offenders, 'a <button> laid out as grid/flex — wrap its content in a span').toEqual([]);
  });

  it('draws focus, which is the only cursor a remote has', () => {
    expect(rules.some((r) => /\[data-nav\][^,]*:focus/.test(r.selector) && /outline|box-shadow/.test(r.body))).toBe(true);
  });
});

/** Source text without its comments: what a comment names is not code. */
const code = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$|\s\/\/.*$/gm, '');

describe('rendering performance (bli-app:ui, references/performance.md)', () => {
  const APP = read('src/App.tsx');

  it('applies the device profile in the entry module, after the polyfills and the Chrome 68 shim and before the first render', () => {
    // The entries are .ts, with no JSX: Solid's compiler hoists its own
    // imports above a .tsx module's, so the polyfills would run after Solid.
    // main.tsx and demo.tsx only DEFINE start(): imported, they render nothing.
    for (const [entry, view] of [['src/entry.ts', 'src/main.tsx'], ['src/demoEntry.ts', 'src/demo.tsx']] as const) {
      const ENTRY = code(read(entry));
      expect(ENTRY.indexOf("import '@khimo/bli-app/polyfills'"), entry).toBe(ENTRY.indexOf('import'));
      const shim = ENTRY.indexOf("import './tv/legacy.js'");
      const profile = ENTRY.indexOf('applyDeviceProfile(document.documentElement)');
      expect(shim, entry).toBeGreaterThan(0);
      expect(profile, entry).toBeGreaterThan(shim);
      expect(profile, entry).toBeLessThan(ENTRY.indexOf('start(document'));
      const VIEW = code(read(view));
      expect(VIEW, view).toMatch(/export function start\(root: HTMLElement\)[^{]*\{[\s\S]*?return render\(/);
      expect(VIEW, view).not.toMatch(/^render\(/m);
      expect(VIEW, view).not.toMatch(/applyDeviceProfile/);
    }
  });

  it('waits behind a skeleton that drives the remote: the terms can arrive while the panel is not mounted', async () => {
    expect(APP).toMatch(/fallback=\{<TvWaiting appName="[^"]*" \/>\}/);
    const { TvWaiting } = await import('../src/tv/SessionScreens.jsx');
    mount(() => (
      <>
        <TvWaiting appName="App" />
        <div role="dialog" aria-modal="true"><button type="button">Accept</button></div>
      </>
    ));
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true');
    expect(document.activeElement?.textContent).toBe('Accept');
  });

  it('offers the Effects setting, which the remote reaches and OK cycles', async () => {
    await opened();
    const effects = screen.getByRole('button', { name: /effects/i });
    expect(effects.hasAttribute('data-nav')).toBe(true);
    expect(document.documentElement.getAttribute('data-effects')).toBe('auto');
    fireEvent.click(effects);
    expect(document.documentElement.getAttribute('data-effects')).toBe('full');
    fireEvent.click(effects);
    fireEvent.click(effects);
    expect(document.documentElement.getAttribute('data-effects')).toBe('auto');
  });

  it('refreshes a camera still only while the page is shown, and at once when it comes back', () => {
    vi.useFakeTimers();
    let hidden = false;
    const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
    try {
      // A component runs once: the tick is drawn, and the test reads what is drawn.
      let tick!: Accessor<number>;
      mount(() => { tick = createTick(1000); return <output>{tick()}</output>; });
      const seen = (): string | null | undefined => document.querySelector('output')?.textContent;
      vi.advanceTimersByTime(1000);
      flush();
      expect(seen()).toBe('1');
      hidden = true;
      document.dispatchEvent(new Event('visibilitychange'));
      flush();
      vi.advanceTimersByTime(5000);
      flush();
      expect(seen()).toBe('1');
      hidden = false;
      document.dispatchEvent(new Event('visibilitychange'));
      flush();
      expect(seen()).toBe('2');
    } finally {
      cleanup();
      vi.useRealTimers();
      delete (document as { hidden?: boolean }).hidden;
      if (descriptor) Object.defineProperty(Document.prototype, 'hidden', descriptor);
    }
  });

  it('never transitions a box-shadow: the ring appears with the focus, and the scale carries the motion', () => {
    const transitions = [...CSS.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/transition:\s*([^;]+);/g)].map((m) => m[1]!);
    expect(transitions.filter((t) => /box-shadow|\ball\b/.test(t))).toEqual([]);
    expect(CSS.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/will-change/);
  });
});
