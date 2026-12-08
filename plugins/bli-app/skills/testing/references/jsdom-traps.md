# jsdom traps

Every one of these has produced a green test for broken code, or a failing test
for working code. Copy the workarounds.

---

## 1. There is no `PointerEvent`

Testing Library maps `fireEvent.pointerDown` to `window.PointerEvent`, which
jsdom does not implement — so it falls back to a bare `Event` **with no
`clientX` at all**. Every coordinate arrives `undefined`, arithmetic yields
`NaN`, and the assertion fails for a reason that has nothing to do with the
code.

```ts
function pointer(target: Element, type: string, clientX: number): void {
  // MouseEvent of the right type — the onPointerDown handler receives it just
  // the same, and it carries the coordinate.
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  fireEvent(target, event);
  flush();   // from solid-js: draw what the handler wrote, as a browser would after the event
}

function drag(el: HTMLElement, xs: readonly number[]): void {
  el.setPointerCapture = () => undefined;      // jsdom has neither
  el.releasePointerCapture = () => undefined;
  pointer(el, 'pointerdown', xs[0]!);
  for (const x of xs.slice(1)) pointer(el, 'pointermove', x);
  pointer(el, 'pointerup', xs.at(-1)!);
}
```

Guard the production code too — `if (!Number.isFinite(ratio)) return shown;` —
because a non-finite coordinate should never become a command.

## 2. Every element's box is zero

`getBoundingClientRect()` returns all zeroes, so any control that maps a
coordinate to a value computes nothing. Stub the one box under test:

```ts
track.getBoundingClientRect = () => ({
  left: 0, width: 200, right: 200, top: 0, bottom: 0, height: 24,
  x: 0, y: 0, toJSON: () => ({}),
}) as DOMRect;
```

The arithmetic under test is the panel's, not the browser's.

## 3. `localStorage` is a Proxy

```ts
window.localStorage.setItem = () => { throw new Error('denied'); };   // ✗ does nothing
```

jsdom's `Storage` is a proxy whose `set` trap writes a **key** — so that line
stores a string under the key `"setItem"` and leaves the real method in place.
Spy on the prototype:

```ts
const denied = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
  throw new Error('denied');
});
try { … } finally { denied.mockRestore(); }
```

Worth testing: `localStorage` genuinely throws in Safari private mode and when
a browser blocks site data, and a panel must still run on defaults.

Also `window.localStorage.clear()` in `beforeEach`, or one test's settings leak
into the next.

## 4. CSS is not applied

**This is the big one for panels.** jsdom parses no stylesheet unless you hand
it one, so every DOM assertion passes while the layout is broken. Inject the
real file and ask for the computed value:

```ts
const CSS = readFileSync(path.resolve(import.meta.dirname, '../src/styles.css'), 'utf8');

beforeEach(() => {
  style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);
});
afterEach(() => style.remove());

expect(window.getComputedStyle(el).display).toBe('block');
```

A rule that is present but does not apply is exactly the failure being guarded
against — so assert the **computed** value, never the CSS text.

jsdom normalises some values differently (`min-width: 0` reads back as `'0'`,
not `'0px'`); accept either rather than fighting it.

## 5. `matchMedia` may be missing

Guard in production code rather than shimming in tests — a browser old enough
to lack it should also not throw:

```ts
if (typeof window.matchMedia !== 'function') return undefined;
```

## 6. No animation events

`animationend` never fires. Anything that unmounts on it needs a fallback, and
`prefers-reduced-motion` needs the same one in a real browser (the animation
runs in 0.01ms and the event may be missed):

```tsx
createEffect(
  () => closing(),
  (isClosing) => {
    if (!isClosing) return undefined;
    const frame = requestAnimationFrame(() => {
      if (!document.querySelector('.modal--closing')) props.onClose();
    });
    return () => cancelAnimationFrame(frame);
  },
);
```

## 7. A write is not on screen until Solid flushes

A Solid write is drawn at the next flush. A browser runs it after every
event it dispatches; jsdom and Testing Library do not. So
`fireEvent.click(button)` followed at once by an assertion on what the click
drew reads the old DOM, and the test fails for working code — or, worse,
passes for broken code that asserts on an absence.

```ts
import { flush } from 'solid-js';

fireEvent.click(button);
flush();                                   // now the click's writes are drawn
expect(button.hasAttribute('data-intent')).toBe(true);
```

The template's `test/harness.tsx` exports a `fireEvent` that flushes after
each dispatch, and the mock draws its own pushes before they return. What
a promise settles later (a command's answer, a query) needs
`await settle()` or a `findBy*`.

Solid mounts once, so a React test's double mount has no counterpart:
keep the test's intent and drop the double mount.

## 8. Fake timers

`vi.useFakeTimers({ shouldAdvanceTime: true })` — without that option, promises
that resolve on a real macrotask never settle and the test hangs. Restore in a
`finally`.

```ts
vi.advanceTimersByTime(11_000);
flush();          // draw what the timers wrote; `await settle()` if a promise follows
```

## 9. Form submission

A click on a submit button does not reliably raise `submit` in jsdom. Fire it
at the form:

```ts
fireEvent.submit(input.closest('form')!);
```

## 10. Async state from the mock

The mock seeds a microtask after connecting, and command acknowledgements land
on `queueMicrotask`. `await settle()` after `mount` lets the seed land and
draws it; prefer `findBy*` over `getBy*` for anything that depends on state
having arrived.
