/**
 * Moving focus with a TV remote.
 *
 * A remote has five keys that matter — the arrows and OK — plus Back. OK needs
 * nothing from here: a focused <button> already turns Enter into a click. The
 * arrows need geometry, because "the tile to the right" is a question about
 * where things are drawn, not about DOM order. Back is the screen's to decide.
 *
 * The remote reaches EVERY focusable element — buttons, fields, links, and
 * anything with a `tabindex` of 0 or more — so a screen the app did not draw
 * (the SDK's sign-in and terms dialogs, a library's widget) works with the
 * arrows too. Take something out with `tabindex="-1"`; mark the element that
 * should hold focus first with `data-nav-default`. While a `role="dialog"`
 * (or `data-nav-scope`) element is open, focus stays inside it. Use real
 * <button>s, so OK, a click and the Magic Remote's pointer all do the same.
 *
 * Back closes the topmost dialog by pressing its button marked
 * `data-nav-back` (its Cancel or Close); only with no such dialog open does it
 * reach the screen's `onBack`.
 *
 * In a text field, left and right move the caret until it reaches an end, and
 * only then move focus; up and down always move focus. In something that
 * scrolls (`overflow-y: auto` or `scroll`, as a focused terms text), up and
 * down scroll it first — never in a tile that only clips its layers.
 *
 * The opposite arrow undoes the last move (right into a pane, left goes back
 * to the item it came from). Controls are measured at rest — a focus-scaled
 * tile at its layout size — and one that is not laid out is never a target.
 *
 * Facts this relies on (LG webOS TV developer guide, "Back Button" and "Magic
 * Remote"): Back arrives as keyCode 461 and its `key` reads "Unidentified", so
 * keys are matched on `keyCode`. If nothing handles it, webOS goes back in the
 * page's history, which for an app opened at its root means leaving the app.
 */

import { onSettled } from 'solid-js';

export const KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 461 } as const;

export type Direction = 'left' | 'up' | 'right' | 'down';

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const DIRECTION: Readonly<Record<number, Direction>> = {
  [KEY.LEFT]: 'left', [KEY.UP]: 'up', [KEY.RIGHT]: 'right', [KEY.DOWN]: 'down',
};

/**
 * The candidate to move to from `from` in `dir`, or undefined at an edge.
 *
 * Only what lies wholly beyond `from` in that direction counts. Of those, an
 * element IN LINE (overlapping `from` across the axis) always wins over one off
 * to the side, nearest first — that is what a person pressing "left" expects;
 * between in-line ones equally near, the one whose centre is best aligned with
 * `from`'s wins (down from a wide card lands under its middle, not on the
 * row's first tile). Only when nothing is in line does a diagonal one count,
 * by the gap along the direction plus twice the offset across it — and only
 * within reach: an offset across of more than three times `from`'s own size
 * (or the gap, if larger) is a leap across the screen, not "that way".
 */
export function pickNext<T extends Rect>(from: Rect, candidates: readonly T[], dir: Direction): T | undefined {
  const horizontal = dir === 'left' || dir === 'right';
  const ownSize = horizontal ? from.bottom - from.top : from.right - from.left;
  const centre = (r: Rect): number => (horizontal ? r.top + r.bottom : r.left + r.right) / 2;
  let best: T | undefined;
  let bestCost = Infinity;
  let bestInLine = false;
  for (const to of candidates) {
    const gap =
      dir === 'right' ? to.left - from.right :
      dir === 'left' ? from.left - to.right :
      dir === 'down' ? to.top - from.bottom :
      from.top - to.bottom;
    if (gap < -1) continue; // not beyond: overlapping or behind
    const across = horizontal
      ? Math.max(0, to.top - from.bottom, from.top - to.bottom)
      : Math.max(0, to.left - from.right, from.left - to.right);
    const inLine = across === 0;
    if (bestInLine && !inLine) continue;
    if (!inLine && across > 3 * Math.max(ownSize, gap)) continue; // out of reach
    const cost = inLine
      ? Math.max(0, gap) + Math.abs(centre(to) - centre(from)) / 10
      : Math.max(0, gap) + 2 * across;
    if ((inLine && !bestInLine) || cost < bestCost) {
      best = to;
      bestCost = cost;
      bestInLine = inLine;
    }
  }
  return best;
}

/**
 * Where focus may go: inside the topmost open dialog (`role="dialog"` or
 * `data-nav-scope`), else the whole page. An overlay that left the tiles
 * behind it reachable would let the arrows walk out of it unseen.
 */
function scope(): ParentNode {
  const open = document.querySelectorAll('[role="dialog"], [data-nav-scope]');
  return open.length > 0 ? open[open.length - 1]! : document;
}

/** Everything a remote can land on: what the browser itself would Tab to. */
export const NAVIGABLE = [
  'button', 'input:not([type="hidden"])', 'select', 'textarea', 'a[href]',
  '[tabindex]', '[data-nav]',
].join(', ');

/** The elements the arrows move between, in the current scope. */
export function navigable(root: ParentNode = scope()): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(NAVIGABLE)).filter((el) =>
    !(el as HTMLButtonElement).disabled &&
    el.getAttribute('tabindex') !== '-1' &&
    !el.closest('[hidden], [aria-hidden="true"], [inert]'));
}

function focusDefault(): void {
  const target = scope().querySelector<HTMLElement>('[data-nav-default]') ?? navigable()[0];
  // Shown inside another app's frame (a TV's Home Control), the page itself
  // may not hold the keyboard: ask for it, or no key ever arrives here.
  if (typeof document.hasFocus === 'function' && !document.hasFocus()) window.focus();
  target?.focus();
}

function hasFocus(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLElement && navigable().indexOf(active) >= 0;
}

const TEXT = /^(text|password|search|email|url|tel|number|)$/;

/** Left/right belong to the caret while it can still move that way. */
function caretTakes(el: HTMLElement, dir: Direction): boolean {
  if (dir !== 'left' && dir !== 'right') return false;
  if (el instanceof HTMLTextAreaElement) return true;
  if (!(el instanceof HTMLInputElement) || !TEXT.test(el.type)) return false;
  let start: number | null, end: number | null;
  try {
    start = el.selectionStart;
    end = el.selectionEnd;
  } catch {
    return false; // a type with no caret API
  }
  if (start === null || end === null) return false;
  return dir === 'left' ? end > 0 : start < el.value.length;
}

/**
 * Up/down scroll a focused scrollable element until it reaches an end.
 *
 * Only a box that scrolls (`overflow-y: auto` or `scroll`) — a tile that clips
 * its layers with `overflow: hidden` is "taller inside" too, and scrolling it
 * would slide its own contents on the first press and move on the second.
 */
function scrolls(el: HTMLElement, dir: Direction): boolean {
  if (dir !== 'up' && dir !== 'down') return false;
  const overflowY = window.getComputedStyle(el).overflowY;
  if (overflowY !== 'auto' && overflowY !== 'scroll') return false;
  if (el.scrollHeight <= el.clientHeight) return false;
  const room = dir === 'down' ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
  if (room <= 0) return false;
  el.scrollTop += (dir === 'down' ? 1 : -1) * Math.min(room, el.clientHeight * 0.8);
  return true;
}

/**
 * Where a control is laid out, or undefined when it is not (display: none, a
 * collapsed ancestor: 0×0 at 0,0). Measured AT REST: a focused tile drawn at
 * `scale(1.04)` reaches over its neighbours as drawn, so the box is its layout
 * size (offsetWidth/Height) around the drawn centre, which a transform keeps.
 */
export function restRect(el: HTMLElement): Rect | undefined {
  const drawn = el.getBoundingClientRect();
  if (drawn.width === 0 && drawn.height === 0) return undefined;
  const width = el.offsetWidth > 0 ? el.offsetWidth : drawn.width;
  const height = el.offsetHeight > 0 ? el.offsetHeight : drawn.height;
  const x = (drawn.left + drawn.right) / 2;
  const y = (drawn.top + drawn.bottom) / 2;
  return { left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 };
}

const OPPOSITE: Readonly<Record<Direction, Direction>> = { left: 'right', right: 'left', up: 'down', down: 'up' };

function isBack(event: KeyboardEvent): boolean {
  if (event.keyCode === KEY.BACK || event.key === 'Escape' || event.key === 'GoBack' || event.key === 'BrowserBack') {
    return true;
  }
  // Backspace stands in for Back on a desktop — except while typing.
  const target = event.target as HTMLElement | null;
  return event.key === 'Backspace' && !(target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export interface RemoteNavigationOptions {
  /**
   * Back was pressed. Return true if the screen used it (closed an overlay,
   * went up a level); false lets it through to the TV, which leaves the app.
   * Never return true at the top level: the viewer would have no way out.
   */
  readonly onBack?: () => boolean;
}

/**
 * Arrow-key focus for the whole page. Mount it once, at the top.
 *
 * Something always holds focus: on mount, and again whenever the focused
 * element disappears (a list re-rendered, an overlay closed) — otherwise the
 * next arrow press would do nothing and the viewer would see no cursor at all.
 */
export function installRemoteNavigation(onBack: () => boolean): () => void {
  focusDefault();

  // The last arrow move, so the opposite arrow can undo it: right into a
  // pane and left again returns to the rail item the viewer came from,
  // whatever the geometry would pick.
  let last: { from: HTMLElement; to: HTMLElement; dir: Direction } | undefined;

  const onKeyDown = (event: KeyboardEvent): void => {
    if (isBack(event)) {
      const open = scope();
      const close = open === document ? null : (open as Element).querySelector<HTMLElement>('[data-nav-back]');
      if (close) {
        event.preventDefault();
        close.click();
        return;
      }
      if (onBack()) event.preventDefault();
      return;
    }
    const dir = DIRECTION[event.keyCode];
    if (!dir) return;
    const from = document.activeElement as HTMLElement;
    if (hasFocus() && caretTakes(from, dir)) return; // the field moves its caret
    // The arrows would otherwise scroll the page as well.
    event.preventDefault();
    if (!hasFocus()) {
      focusDefault();
      return;
    }
    if (scrolls(from, dir)) return;
    const candidates = navigable();
    let target: HTMLElement | undefined;
    if (last && last.to === from && last.dir === OPPOSITE[dir] &&
        candidates.indexOf(last.from) >= 0 && restRect(last.from)) {
      target = last.from;
    } else {
      const here = restRect(from) ?? from.getBoundingClientRect();
      const measured: Array<Rect & { el: HTMLElement }> = [];
      for (const el of candidates) {
        if (el === from) continue;
        const r = restRect(el);
        if (r) measured.push({ ...r, el });
      }
      target = pickNext(here, measured, dir)?.el;
    }
    if (target) {
      last = { from, to: target, dir }; // before focus(): its focusin keeps it
      target.focus();
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };

  // Focus moved some other way (the pointer, the app): there is no move to undo.
  const onFocusIn = (event: FocusEvent): void => {
    if (last && event.target !== last.to) last = undefined;
  };

  // The Magic Remote is also a pointer: hovering a tile focuses it, so the
  // highlight and the arrows never disagree about where the viewer is.
  const onPointerOver = (event: MouseEvent): void => {
    const target = (event.target as HTMLElement | null)?.closest?.(NAVIGABLE);
    if (target instanceof HTMLElement && target !== document.activeElement) target.focus();
  };

  // When a dialog opens, remember what had focus, and give it back on close
  // — the viewer returns to the tile they opened, not to the first one. A
  // stack of the scopes opened: a dialog over a dialog (a scene's question
  // over the camera view) gives focus back when it closes, too.
  const opened: Array<{ scope: ParentNode; opener: HTMLElement | undefined }> = [];
  let current = scope();
  const refocus = new MutationObserver(() => {
    // A root nobody unmounted (a test's) is still observed when its
    // environment is torn down, and a change queued before then is reported
    // after: there is no page left to give focus to.
    if (typeof document === 'undefined') return;
    const now = scope();
    if (now !== current) {
      current = now;
      // Back to the page, or to a scope already open: everything above it closed.
      const at = now === document ? -1 : opened.findIndex((entry) => entry.scope === now);
      if (now === document || at >= 0) {
        const back = opened.splice(at + 1)[0]?.opener;
        if (back && document.contains(back)) {
          back.focus();
          return;
        }
      } else {
        const active = document.activeElement;
        opened.push({ scope: now, opener: active instanceof HTMLElement ? active : undefined });
      }
    }
    if (!hasFocus()) focusDefault();
  });
  refocus.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('focusin', onFocusIn);
  document.addEventListener('mouseover', onPointerOver);
  return () => {
    window.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('focusin', onFocusIn);
    document.removeEventListener('mouseover', onPointerOver);
    refocus.disconnect();
  };
}

/** In the app's root (under its owner), once: see installRemoteNavigation. `options.onBack` is read at each Back. */
export function createRemoteNavigation(options: RemoteNavigationOptions = {}): void {
  onSettled(() => installRemoteNavigation(() => options.onBack?.() ?? false));
}
