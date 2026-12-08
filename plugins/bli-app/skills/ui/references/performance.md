# Rendering performance: the SDK's part and the app's

What `@khimo/bli-app` does so that an app stays smooth on a slow
device, and what the app does with it. The adaptation logic is not Solid's:
the device profile, its measurements, its record and its attribute contract
are the engine's (`@khimo/bli-app-engine`, re-exported by the SDK and by
its `./core`), the same code the React edition runs. Only the thin binding a
component reads is Solid's. So **a device measured by a React app keeps its
tier in a Solid app on the same gateway, and back**: both read and write the
one record, `bli.deviceProfile.v2`, with the same thresholds.

The startup and delivery numbers below were measured by the SDK's own
harness: Playwright's Chromium and a Chrome 68 build (the browser of an LG
webOS 5 TV), CPU throttled with DevTools, against bli-mockup. The drawing
numbers are DevTools traces of the templates' own CSS in the same two
browsers, and of the built templates through `/bli-app:verify`'s
performance step. **CPU throttling does not slow
the GPU** ([Chrome](https://developer.chrome.com/blog/devtools-grounded-real-world)),
so a run on the real TV is the authority; these numbers say which way a
choice goes, not how fast a given TV is.

The startup and delivery figures in §2 and §3 were measured on the React
edition. The Solid edition implements the same policies (the same gate, the
same delivery values, the same profile), and they hold as policies; the
milliseconds are React's. Where Solid was measured against React on the same
harness, the figures are in §2, "Solid's startup model".

## 1. What the SDK does without being asked

| | What happens | What you notice |
|---|---|---|
| State once per frame | Lines from the gateway are applied as they arrive; the signals a component reads are written once per animation frame, each (resource, field) once (`delivery`, §3). While the page is hidden, on a macrotask. | The startup burst is a handful of updates instead of one per row. |
| Local writes at once | An optimistic overlay (a press, a drag) is written to its signal synchronously, whatever the delivery. | Press intent is on screen in the frame of the press. |
| Per-binding reads | A façade's getters (`createRenderer(a).volume`, `createDimmer(a).level`) and `createResourceField(a, f)()` are tracked reads of one field. A component runs once; only the JSX expression or memo that read a field runs again when it changes. | A volume push redraws the volume bar's text node, not the queue, and not the component. |
| Memoised index | `statesOf`, `commandsOf`, `byType`, … are computed once and frozen. | Copy one before sorting it. |
| Paging | `createContentBrowse` keeps rows' objects across an append and an unchanged refresh. | A keyed `<For>` (and a virtualized list) keeps its rows mounted. |
| The startup gate | `<BliApp>` shows its `fallback` until the first publishing document is in and the startup burst is over, then mounts the panel once. | See §2. |

## 2. Startup: the panel mounts after the first document (default on)

`<BliApp>` draws its `fallback` from the session check until the first
publishing document is in, then mounts the panel once, with the whole house.
Mounted earlier, every component renders once empty and again when the
document lands; on a slow TV that second render is a long task the first
state waits behind.

Measured at 20× CPU throttling, before → after:

| Link | First meaningful render, Chrome 68 | Chromium | The panel's first frame, Chrome 68 (the fallback until then) |
|---|---|---|---|
| LAN | 2347 → 1238 ms (−47 %) | 2299 → 1912 ms (−17 %) | 777 → 1096 ms |
| Wi-Fi (5 Mbit/s, 40 ms) | 2507 → 2230 ms (−11 %) | 2671 → 2461 ms (−8 %) | 1431 → 2074 ms |
| Remote (1.5 Mbit/s, 150 ms) | 4569 → 4150 ms (−9 %) | 4596 → 4434 ms (−3.5 %) | 3084 → 4007 ms |

**The trade-off, per link:** the full panel comes sooner on every link, most
on a LAN; the price is the last column — the fallback stays on screen
0.3–0.9 s longer, and there is no empty grid before the full one. At full
speed there is no difference. So:

- **The fallback is what the person looks at for that time.** Draw a
  skeleton of the app's own frame — its bar, the outline of its tiles — never
  a blank screen and never a lone spinner (`blank-loading-state`). It is
  mounted once, from the session check to the document, so its own state
  carries over.
- Only the **first** load is waited for. A refresh, a reconnect, a new
  revision never unmounts the panel. Another gateway (a new `wsUrl`) is a
  first load again.
- The wait is **bounded**: after `indexWaitMs` (default 2000 ms) the panel
  mounts with the document still loading (`isLoadingIndex`), so the panel
  must still draw its own loading state — the same skeleton. `Infinity` waits
  for as long as the load takes.
- A failed first load mounts the panel, which reads `useBli().indexError()`
  and says why. `createIndexWait()` gives the panel the same wait as an
  object (`pending`, `failed`, `slow`, `retry()`) for its own "reading the
  house" screen, slow after `slowAfterMs` (default `SLOW_AFTER_MS`, 2500 ms).
- **The terms open the gate.** A `451` holds every request, the document's
  among them, until the terms are accepted, so while they are pending the
  panel mounts at once and the document renders into it when it lands.
  Whatever the panel does for every screen — a TV's remote navigation — is
  there for the terms. The TV template's fallback drives the remote as well,
  for the moments before the panel mounts. While the terms hold the
  document, the startup wait is not "slow".
- **It also waits for the startup burst**: the link up and the state lines
  quiet for one timer task, inside the same `indexWaitMs`. Where the
  document lands before the state, mounting at the document rendered every
  tile twice. Measured (six runs per case): on Wi-Fi with gzip, Chromium at
  20×, every tile now renders once in every run and the first meaningful
  render is 15 % sooner. On the remote link with gzip every Chromium run
  still renders more than 384 tiles (441–746; only Chrome 68 had runs at
  384, two in six), and on a LAN some runs render twice: the state can
  arrive in pieces and the wait end between them. Chrome 68 on Wi-Fi with gzip: its longest task 1082 →
  776 ms, the render the same within the spread. The play queue is asked
  once in every run of every case. A link that fails does not hold it; the
  fallback stays up until then. With `indexWaitMs={Infinity}` a link that
  never pauses holds the panel: keep a finite bound.
- **The session check starts at once.** `<BliApp>` sends its `/ws/hip` probe
  while it first renders: on the remote links (Chromium at 20×) the document
  is requested about 0.1 s sooner; on a LAN, on Wi-Fi and in Chrome 68
  nothing moves beyond the spread. Nothing to do in the app.
- **`startSessionCheck(api)`, optional.** An entry module that makes its
  own `Api` can ask the same question before `render()` —
  `startSessionCheck(api)` from `@khimo/bli-app/auth`, then
  `<BliApp api={api}>`; with no `whoami` cookie it sends nothing. Measured
  on a LAN only: the probe leaves 47–70 ms sooner (Chrome 68 47, Chromium 70,
  at 20×), the document request not
  beyond the spread. A question started for an `api` no `<BliApp>` is given
  is a handshake spent for nothing. FIXME: measure it on the remote links
  before recommending it.
- `mountBeforeIndex` brings back the empty grid, at the startup cost above.
  With `BliProvider` directly: `waitForIndex` and `fallback`. It does not
  know about the terms (they are `<BliApp>`'s): a 451 holds its gate until
  `indexWaitMs` runs out, so an app that assembles its own session opens it
  itself while the terms are pending, or keeps the wait short.
  (`BliProvider`'s `openNow` opens its gate from outside.)
- **A slow start says so.** Over a remote link the session check and the
  first document can each take seconds. `<BliApp>`'s default `fallback` is
  `BliStartupNotice` (unstyled; its texts `DEFAULT_STARTUP_TEXTS`,
  replaceable): it reads `useSession().startup` — the phase (`checking`,
  `reading`), whether it has become `slow` (after `slowAfterMs`), `retry()`
  and `signIn()`. An app that draws its own skeleton as the fallback reads
  the same `startup` to add the words and the Retry. `createSlowAfter(key,
  ms)` is the clock behind it, for a wait of the app's own.

### Solid's startup model

Solid has no virtual DOM and no time slicing: a component runs once, and
what it returns is mounted in one task. What follows from it, measured on
the SDK's harness against the React edition (six interleaved runs, a
verdict only where the ranges do not overlap):

- **Cheaper to hold.** The bundle is smaller (gzip 74.5 KB against
  105.5 KB for the same panel) and the heap after startup lower (8.1 MB
  against 9.4 MB, Chrome 68 at 20× CPU); a focus walk and a 10 Hz state
  stream drop about half as many frames over 25 ms on Chrome 68.
- **The first meaningful render can come later.** On the remote link
  (Chrome 68 and Chromium) and on Wi-Fi (Chromium) React's came sooner: the
  mount is synchronous, in the document's microtask chain, and nothing
  yields inside it. A large first screen is one long task.
- So: **keep the first screen small** (the house's frame, then the rooms),
  mount a long list a slice per task with `createProgressive(items, { slice
  })` and hand its accessor to `<For>`, or virtualize it (§6), and never
  mount a hidden screen ahead of time. Chrome 68's Long Tasks API can miss
  that mount task: trust a DevTools trace, not a long-task count.

FIXME: the "open the gate one task later" experiment (whether it improves
the first state on Chrome 68 over a LAN) is not measured yet; until it is,
the gate opens as React's does.

## 3. When components hear about state: `delivery`

```tsx
<BliApp delivery="frame">     // the default
<BliApp delivery="leading">   // 'frame', but an isolated update is drawn at once
<BliApp delivery="sync">      // per line, as before 0.11.0
```

| | `'frame'` (default) | `'leading'` (opt in) | `'sync'` |
|---|---|---|---|
| When a line reaches the signals | coalesced into the next animation frame, each (resource, field) once | the same, but an isolated line is drawn at the end of its own task | each line at once, in Solid's own microtask batch |
| Measured on the React edition, the same policy | an isolated update 22–42 ms (p50); the startup burst a handful of updates instead of one per line; the first meaningful render about 1.7–1.8 s sooner than `'sync'` at 20× | an isolated update 7–13 ms; a 50-line burst at 20× (Chrome 68) 110 ms against `'frame'`'s 66 | an isolated update 8–15 ms at full speed; one update per line |

`delivery` also takes a `DeliveryScheduler` of your own (the engine's
type), on `<BliApp>` and on `<BliProvider>`. Local optimistic writes are
drawn at once whatever it is.

**Use `'leading'`** when the app's point is a reaction to one change at a
time — a volume knob turned at the product, a doorbell, a single sensor —
and the person is watching for it. **Keep `'frame'`** for everything that
starts with a burst (a house of rows, a queue, a browse page). `'sync'` only
when the app renders so little that commit count does not matter.

`createMockBli` uses `'sync'` and flushes after every push, so in a test a
push is on screen when `pushState` returns.

There are no state or settlement listeners to throw from: a component reads
what it needs (`createResourceCommand(a).settled`,
`useBli().live.lastSettlement(a)`) and Solid runs that binding again.

## 4. The device profile

The SDK **describes** the device; the app's CSS **renders** for it, through
attributes on `<html>`.

### Wiring: the entry module, before `render()`

`src/entry.ts`, the module `index.html` loads, has **no JSX**, in this
order:

```ts
// 1. What Solid's runtime needs on Chrome 68: before anything imports Solid.
import '@khimo/bli-app/polyfills';
import { applyDeviceProfile } from '@khimo/bli-app/core';

// 2. main.tsx only DEFINES start(); it renders nothing as it is imported.
import { start } from './main.jsx';

// 3. The profile's attributes on <html>, then 4. the first render.
applyDeviceProfile(document.documentElement);
start(document.getElementById('root')!);
```

```tsx
// src/main.tsx
import { render } from '@solidjs/web';
import { App } from './App.jsx';
import './styles.css';

export function start(root: HTMLElement): () => void {
  return render(() => <App />, root);
}
```

Why the split: imports run before the importing module's own lines, so a
`main.tsx` that rendered at its top level would render before the entry
applied the profile; and Solid's compiler hoists its `@solidjs/web` imports
above a `.tsx` module's own, so polyfills imported at the top of `main.tsx`
would run after Solid. The body is empty until `render()`, so the first
paint already has the attributes; called later, the first frame flashes
(`no-device-profile`, which looks for `applyDeviceProfile` before
`render()`). No inline script is needed (the CSP forbids one).

### The attribute contract

| Attribute | Values | Meaning |
|---|---|---|
| `data-tier` | `high` \| `mid` \| `low` | How much rendering this device carries. **Measured**, never guessed. |
| `data-motion` | `full` \| `reduced` | The motion the person wants. |
| `data-effects` | `auto` \| `full` \| `reduced` | The app's Effects setting, as chosen. |
| `data-capability` | `modern` \| `legacy` | `legacy`: one of `backdrop-filter`, `scroll-snap`, `env(safe-area-inset-*)`, the `prefers-reduced-motion` query is missing (Chrome 68). |
| `data-fx-backdrop-filter` | `yes` \| `no` | `no`: a flat fallback, never a blur. |
| `data-fx-scroll-snap` | `yes` \| `no` | `no`: focus-driven `scrollIntoView`. |
| `data-fx-contain` | `yes` \| `no` | `contain: paint`. |
| `data-fx-content-visibility` | `yes` \| `no` | `content-visibility`. |
| `data-fx-focus-visible` | `yes` \| `no` | `no`: style `:focus`. |
| `data-fx-safe-area` | `yes` \| `no` | `env(safe-area-inset-*)`. |
| `data-fx-linear-easing` | `yes` \| `no` | CSS `linear()`. `no`: precomputed keyframes. |
| `data-fx-reduced-motion-query` | `yes` \| `no` | `no`: the Effects setting is the only motion switch. |

### The policy: optimistic

- **Every device starts at `high`**, a 2-core Chrome 68 TV included.
- What the browser supports chooses **fallbacks** (`data-fx-*`), never the
  tier. Cores, memory and the browser version are diagnostics only.
- **Only measured frames lower the tier**: frames are watched only while the
  page is visible and animating (2 s after an input, or after `pulse()`); in
  250 ms windows, a window is slow above a 25 ms mean, and when 75 % of the
  last 10 are slow the tier steps down one (`high` → `mid` → `low`). It never
  steps up within a session.
- The measured tier is remembered **per device and per app**, and steps back
  up after three measured sessions without a step down.

- A device whose tier flip-flops (stepped up, then down again) is pinned
  where it fell after `PROFILE_FLIP_FLOPS_TO_PIN` such undone step-ups.
- The record is `bli.deviceProfile.v2` (`DEVICE_PROFILE_STORAGE_KEY`), at
  most `PROFILE_MAX_RECORDS` devices and apps. The constants are the
  engine's exports (`PROFILE_WINDOW_MS`, `PROFILE_SLOW_FRAME_MS`,
  `PROFILE_OUT_OF_BOUNDS_SHARE`, `PROFILE_CLEAN_SESSIONS_TO_STEP_UP`, …),
  the same in both editions: never copy them into the app.

These thresholds are starting values, to be calibrated on the real TV.

### The Effects setting: `auto | full | reduced` — in every app

| Setting | Tier | Motion |
|---|---|---|
| `auto` | measured | the system's |
| `full` | `high`, pinned | `full`: the person chose it in this app |
| `reduced` | `low` | `reduced` |

On webOS 5 (Chrome 68 has no `prefers-reduced-motion`) it is the **only**
reduced-motion switch, so every app shows it. It is kept once for the
browser: every app on a gateway shares one origin, so reducing effects in
one app means all of them.

```tsx
import { createDeviceProfile } from '@khimo/bli-app';

const device = createDeviceProfile();
// Tracked getters: read them where they are drawn, never destructure them.
device.profile.tier;      // 'high' | 'mid' | 'low', with motion, supports, capability, reasons
device.override;          // 'auto' | 'full' | 'reduced'
device.setOverride('reduced');
device.pulse();           // count the next moments as animating, so their frames are measured
```

`createDeviceProfile()` reads the page's controller, the one the entry
module started: one signal for the whole session, and no second frame
watcher. If the entry never started it, the device is read and the profile
is started on `<html>` once the caller has settled (nothing is written
while a component renders), and the first paint has flashed: wire the
entry. `createDeviceProfile(controller)` is the owner-free form, over a
`DeviceProfileController` of your own, for a test or code outside a
component.

Both templates draw it as one quiet button that cycles Auto → Full → Reduced
(`EffectsSetting` in `src/panel/Effects.tsx`, over `createDeviceProfile()`;
any button attribute passes through, so the TV passes `data-nav` and its
tile `class`): a
button, so OK, a click and a tap all change it, and press feedback comes with
it. The panel puts it at the foot of the page, the TV at the foot of the
screen.

## 5. The tier contract in CSS

```css
/* low: what a slow device stops drawing */
[data-tier="low"] .ambient,
[data-tier="low"] .skeleton { animation: none; }
[data-tier="low"] [data-intent]::after,
[data-motion="reduced"] [data-intent]::after {  /* a still badge: see below */
  top: 1.2vmin; right: 1.2vmin; bottom: auto; left: auto;
  width: 2.4vmin; height: 2.4vmin; border-radius: 50%;
  background: var(--accent); box-shadow: none;
  animation: none; opacity: 1;
}
[data-tier="low"] .glass { backdrop-filter: none; background: var(--surface); }
[data-tier="low"] .card { box-shadow: var(--shadow-static); }

/* reduced motion: opacity fades only */
[data-motion="reduced"] .is-pressed { transform: none; filter: brightness(0.82); }
[data-motion="reduced"] [data-nav]:focus { transform: none; } /* the ring alone */
[data-motion="reduced"] .is-pending { animation: none; }

/* a capability missing: the fallback, never a broken effect */
[data-fx-backdrop-filter="no"] .sheet { background: var(--surface); }
```

- `[data-tier="low"]` turns off blur and backdrop effects, ambient and
  infinite animations, parallax and video previews; keeps shadows static.
  It does not shorten transitions: `transition-duration: 80ms` at low
  instead of 140 cost more, not less — on the TV template, Chrome 68's
  paint over 3 s of focus moves went 4–5 ms → 8–10 ms; with the TV
  template's tile CSS pressed 12 times in turn, 4 → 7–8 ms (Chromium
  raster 10–12 → 32–39 ms). The panel dropped the rule too: not measured
  on its own CSS, and kept off because nothing showed it helps.
- **Press feedback and the focus ring stay at every tier** — they are
  mandatory, only cheaper. The in-flight cue stays drawn, still, and is
  never the focus ring: the outer accent ring is the remote's cursor and
  belongs to `:focus` alone, so a tile in flight that drew it would look
  focused.
- **A glow held still costs more than one that breathes.** Animating its
  opacity keeps the `::after` on a layer of its own, rastered once; stopped,
  it is painted into the tile and rastered again at every focus move. On the
  TV template's glow (12 tiles in flight, focus walking, 3 s, Chromium):
  raster 446–499 ms held still against 102–141 breathing. So wherever
  the glow would be held still — `low`, and reduced motion at any tier —
  a still cue replaces it. The candidates, measured the same way in both
  browsers (interleaved rounds, raster in Chromium, paint in Chrome 68;
  the badge rows from a later set of six):

  | still cue | Chromium raster | Chrome 68 paint |
  |---|---|---|
  | none at all | 52–57 ms | 4–5 ms |
  | inset ring, no blur | 68–80 ms | 5–6 ms |
  | inset ring on its own layer | 56–57 ms | 4–5 ms |
  | **corner badge, 2.4vmin (shipped)** | **38–58 ms** | **4–8 ms** |
  | corner badge on its own layer | 28–54 ms | 3–6 ms |
  | high tier's breathing glow, for scale (pooled: `cue3` and `r3`) | 71–95 ms | 3–6 ms |

  So the template draws a still badge in the corner: the cheapest in
  Chromium, within the noise of the others in Chrome 68, and nothing like
  the focus ring. A layer of its own (`will-change`) gained nothing beyond
  the noise, so it has none. Keep the corner clear of text (the template
  pads `.tile__name`).
  If an app keeps an inset ring instead, write its width
  `calc(var(--ring) * 1)`, never a bare `var(--ring)`: where `--ring` is a
  whole shadow, `inset 0 0 0 var(--ring)` is invalid and the rule drops.
  A thin ring with no blur (the panel's) costs nothing held still.
- `[data-motion="reduced"]` keeps opacity fades only, and the in-flight cue
  is the still badge. Keep the
  `@media (prefers-reduced-motion: reduce)` block too, for a page the profile
  never ran on.
- The `data-fx-*` attributes choose fallbacks.
- The templates' "Rendering tiers" sections (`styles.css`, and the TV's
  `tv.css`) are the same CSS in both editions, rule for rule: a Solid app
  starts from them and keeps them.

An app that draws a blur, a `backdrop-filter` or an infinite animation and
no `[data-tier]` rule is `missing-tier-css`.

## 6. Rules for what the app draws

| Rule | Why (source) |
|---|---|
| Animate only `transform` and `opacity`. A ring, a glow or a pulse is drawn once on a `::after` and its `opacity` animates. | Everything else is laid out or painted again every frame ([web.dev](https://web.dev/articles/animations-guide), [Ahlin](https://tobiasahlin.com/blog/how-to-animate-box-shadow/)). Measured on the templates' in-flight ring, 12 tiles for 3 s: main-thread paint 30–41 ms → 0 in Chrome 68; paint 38–65 ms and raster 229–404 ms → 0 in Chromium; the TV glow's raster 2.1–2.3 s → 0. |
| Never transition `box-shadow`, a size or a position; a focus ring appears with the focus and the scale-up carries the motion. | 20 focus moves in 3 s: paint 21–22 ms → 5–7 ms in Chrome 68; raster 92–120 → 45–55 ms in Chromium. |
| A colour changes at once. Where a smooth change matters (a switch's track beside its sliding knob, a hover tint on a large surface), cross-fade it: [the recipe below](#a-smooth-colour-change-the-cross-fade). Never `transition: background-color` or `color`. | 12 controls, focus walking, 3 s, six interleaved rounds (`r3.jsonl`): a 150 ms background transition 94–127 ms of Chromium raster and 17–20 ms of Chrome 68 paint; the 150 ms cross-fade 49–63 and 5–8; an instant change 34–56 and 4–7. The TV template's switch track does it (`.session__toggle-mark::before`). |
| `will-change` only on the state that lasts as long as an interaction, never at rest, never on `*`. | A last resort ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/will-change)); about 8 MB per full-HD layer on a TV ([Samsung](https://developer.samsung.com/smarttv/develop/guides/web-app-memory-optimization-guide.html)). |
| `contain: content` (or `paint`) on an independent widget. | Chrome 52. |
| Read layout, then write, inside one `requestAnimationFrame`. | [web.dev](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing). |
| CSS transitions, not JS frame loops. Completion from `transitionend`: WAAPI's `.finished` is Chrome 84. | [MDN, `Animation.finished`](https://developer.mozilla.org/en-US/docs/Web/API/Animation/finished). |
| Touch and wheel listeners `{ passive: true }`. A JSX `onTouchMove` / `onWheel` is added without it (`@solidjs/web` delegates the touch events to the root, and attaches the rest plain): add it with `addEventListener(…, { passive: true })` in `onSettled`, removed in the cleanup it returns. | [MDN, passive listeners](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener#improving_scroll_performance_using_passive_listeners). |
| `touch-action: manipulation` on controls; `user-select: none` on controls only, never on text the person reads. | Chrome 36. |
| `overscroll-behavior: contain` on scroll areas. | Chrome 63; before 144 it has no effect on a box with nothing to scroll ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/overscroll-behavior)). |
| A small DOM: Lighthouse warns above 800 nodes and fails above 1,400. | [Chrome](https://developer.chrome.com/docs/lighthouse/performance/dom-size). `/bli-app:verify` reports it per viewport (`dom-size`). |
| A timer that redraws or polls stops while `document.hidden` and ticks once on return; clear it in `onCleanup`. | [Page Visibility API](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API). The TV template's `createTick` does it (`timer-while-hidden`). |
| Long main-thread work in slices under 16 ms; yield with `setTimeout` (`scheduler.yield` is Chrome 129). Solid does not yield: a mount is one task, so a long list mounts through `createProgressive` (a zero-delay timer per slice; a `MessageChannel` does not yield on Chrome 68, whose queued port messages run in one task) or is virtualized. | [web.dev, "Optimize long tasks"](https://web.dev/articles/optimize-long-tasks). |
| Fonts: the one UI font preloaded, `font-display: swap` or `optional` (Chrome 60). The app is one local bundle. | [web.dev, "font-display"](https://web.dev/articles/font-display). |
| Heavy compute (none of the templates has any) would go in a Web Worker; the one worker is hls.js, already allowed by the CSP. | [MDN, Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API); the CSP's `worker-src blob:`. |

### A smooth colour change: the cross-fade

The new colour is drawn once, on a `::before` under the label, and only its
`opacity` moves — the compositor's work, not a repaint per frame. Both
lines on the host matter: `position: relative` places the `::before`, and
`isolation: isolate` makes the host a stacking context, so `z-index: -1`
puts the colour under the label and not behind the whole page. Without
them the colour covers the label (checked in Chromium and Chrome 68: the
label's pixels disappear). Chrome 68-safe: `isolation` is Chrome 41, and
the four offsets stand in for `inset` (Chrome 87).

```css
.control {
  position: relative;
  isolation: isolate;
}
.control::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  z-index: -1;
  border-radius: inherit;
  pointer-events: none;
  background: var(--accent-surface);   /* the colour of the state */
  opacity: 0;
  transition: opacity 150ms ease-out;
}
.control:hover::before,
.control:focus::before,
.control[aria-checked="true"]::before { opacity: 1; }
@media (prefers-reduced-motion: reduce) {
  .control::before { transition: none; }
}
[data-motion="reduced"] .control::before { transition: none; }
```

The host's own `background` stays the resting colour; the state's colour
is the `::before`'s. If the control already uses `::before` (an icon, a
ring), use `::after` the same way, or a child element (`<span
class="control__tint" aria-hidden="true">` with the same rules); never
overwrite a pseudo-element that is already drawing something, or that
drawing disappears. A child under the label needs `z-index: -1` too, in
the same isolated host. The TV template's switch track is this recipe on the
track (`.session__toggle-mark::before`, beside the knob's `::after`).

### Long lists: virtualize above about 100 items

Above about 100 rows a TV holds every one in memory and lays them all out
([Samsung](https://developer.samsung.com/smarttv/develop/guides/web-app-memory-optimization-guide.html)).
Use the SDK's `createVirtualizer`, from `@khimo/bli-app/virtual`:
a Solid binding owned by the SDK over
[TanStack Virtual](https://tanstack.com/virtual/latest/docs/api/virtualizer)'s
framework-free core. `@tanstack/virtual-core` is an **app** dependency
(`npm i @tanstack/virtual-core`; only an app that imports `./virtual`
installs it). Not `@tanstack/solid-virtual`: it is written for Solid 1 and
does not run on Solid 2. The core is the one `@tanstack/react-virtual`
wraps, so the options are TanStack's (`estimateSize`, `overscan`,
`measureElement`, `rangeExtractor`) and the bundle cost the same (about
10.7 KB gzip). It ships ES2020; the app's `build.target: 'chrome68'` lowers
it, and the bundler's Chrome 68 check catches a miss.

```tsx
import { createSignal, flush, For, Show } from 'solid-js';
import { createVirtualizer } from '@khimo/bli-app/virtual';

const [focused, setFocused] = createSignal<number | undefined>(undefined);
let scroller: HTMLDivElement | undefined;
const rows = createVirtualizer<HTMLDivElement, HTMLLIElement>({
  count: () => items().length,          // an accessor: the list may grow
  focused,                              // always rendered, and rendered LAST
  getScrollElement: () => scroller ?? null,
  estimateSize: () => ROW_PX,
  overscan: 4,
});

// The remote moves to row i: the focused index FIRST, flushed, then scroll,
// then focus without a second, native scroll (preventScroll is Chrome 64).
const moveTo = (i: number) => {
  setFocused(i);
  flush();
  rows.scrollToIndex(i, { align: 'auto' });
  scroller?.querySelector<HTMLElement>(`[data-index="${i}"]`)?.focus({ preventScroll: true });
};

<div class="list__scroll" ref={(el) => { scroller = el; }}>
  <ul class="list" style={{ height: `${rows.totalSize()}px` }}>
    <For each={rows.items()} keyed={(row) => row.key}>{(row) => (
      <Show when={items()[row().index]}>{(item) => (
        <li data-index={row().index} tabindex={row().index === focused() ? 0 : -1}
            aria-posinset={row().index + 1} aria-setsize={items().length}
            style={{ transform: `translateY(${row().start}px)` }}>
          {item().name}
        </li>
      )}</Show>
    )}</For>
  </ul>
</div>
```

**The focused row is rendered last, never sorted in.** On engines without
`Element.moveBefore` (every TV in scope: Chrome 68 up to 132) a keyed
`<For>` that moves the focused node among its siblings blurs it. A range
with the focused index sorted in lost the focus on every scroll step on
Chrome 68 and on none in current Chromium, so a desktop check never sees
it. Kept as the last child, it is never moved when the range around it
changes: `createVirtualizer`'s `focused` does that (`items()` is the range,
then the focused row). The same holds for any keyed `<For>` that reorders
around a focused node, virtual or not. The React recipe sorts it in; do not
carry that over.

**The order of a move matters.** Set the focused index, `flush()`, scroll,
and only then `focus()`: the row moves to the end before it holds the
focus. Focused first, it moves while focused, and on Chrome 68 every press
loses the focus. A controller that focuses first (a geometric remote, a
pointer's hover, a click) sets the index from `focusin`, flushes, and
focuses the row again if the move took the focus — the panel template's
`Browse` does this.

**DOM order is not visual order.** Navigate by index (the arrows) or by
where rows are drawn (the remote's geometry), never by DOM order. A roving
`tabindex` (0 on the focused row, -1 on the rest) leaves the list one tab
stop, and each row carries `aria-posinset={index + 1}` and
`aria-setsize={count}`, so assistive technology announces its position.

Proven on Chrome 68 with this binding: 0 focus losses over 198 scroll steps
and 350 presses.

Each row is absolutely positioned at `transform: translateY(start)` inside
a box of `rows.totalSize()`; give it `data-index={index}` and
`ref={rows.measureElement}` when rows differ in height. `scrollToOffset`
and `instance` (the core's own object) are there for what the binding does
not wrap. Never `scroll-snap` on a TV (Chrome 69): focus drives the scroll.

**A long list that must be mounted whole** (a grid of a few hundred tiles a
remote walks, where virtualizing would fight the layout): Solid mounts it
in one task, and nothing runs meanwhile. `createProgressive(items, { slice
})` returns an accessor to hand `<For>` instead: the first `slice` items at
once, one more slice per later task, so no task mounts more than a slice.
It keeps the rows already mounted as the list grows.

A list from `createContentBrowse`, `createPlayqueue` or `createDataQuery`
mapped whole in an app that virtualizes nothing is `unvirtualized-long-list`
(a question: fine when the list stays short).

### Which tile is focused: each tile asks for itself

Where the app keeps the focused index (a remote's grid), keep it in one
signal outside the tiles and give each tile a flag of its own through a
projection: a reader of a projection's key runs again only when that key
changes, so a focus step re-runs the two tiles whose flag moved, not one
comparison per tile.

```tsx
import { createProjection, createSignal, For } from 'solid-js';

const [focus, setFocus] = createSignal(0);
let previous: number | undefined;
const focused = createProjection<Record<number, boolean>>((draft) => {
  const now = focus();
  if (previous !== undefined && previous !== now) draft[previous] = false;
  draft[now] = true;
  previous = now;
}, {});

<For each={tiles()}>{(tile, index) => (
  <Tile tile={tile} focused={focused[index()] === true} onFocus={() => setFocus(index())} />
)}</For>
```

The remote's keys move `focus`; each tile reads only its own key, inside
its JSX. Measured on the SDK's 384-tile bench against the React edition's
per-tile subscription (six interleaved runs, Chrome 68 at 20× CPU): frames
over 25 ms during a focus walk 15.0 against React's 32.5. A short list
gains nothing measurable: `focused={focus() === index()}` is fine there.

### Search and long lists

Type into a field, search on submit or after a pause (the templates search
on submit). A new query to `createContentBrowse` is a transition: the last
results stay on screen until the new first page lands
(`isPending(() => browse.items)` says one is out), so typing never blanks
the list.

### Images

- An explicit size box: `width` and `height`, or a class that sizes it
  (`unsized-image`) — an unsized image is 0×0 until it decodes, then pushes
  everything after it ([web.dev](https://web.dev/articles/optimize-cls)).
- `decoding="async"` (Chrome 65).
- Art at the size it is shown: pick the smallest published image that
  covers the box, never the largest.
- `await img.decode()` before a crossfade, so the fade never shows a half
  image.
- Lazy loading through `IntersectionObserver` (Chrome 51; the entry's
  `isIntersecting` is Chrome 58): `loading="lazy"` is Chrome 77.
- Every external image keeps its `onError` fallback (the CSP).

### Motion tokens

From [Material 3's motion tokens](https://raw.githubusercontent.com/material-components/material-web/main/tokens/versions/v0_192/_md-sys-motion.scss):

| | Duration | Easing |
|---|---|---|
| Press | 100–150 ms | ease-out |
| Small UI (a chip, a toggle) | 200–300 ms | standard `cubic-bezier(0.2, 0, 0, 1)` |
| Enter | as small UI | `cubic-bezier(0.05, 0.7, 0.1, 1)` (emphasized decelerate) |
| Exit | ~200 ms | `cubic-bezier(0.3, 0, 0.8, 0.15)` |

A spring is precomputed into keyframes: CSS `linear()` is Chrome 113. Every
motion can be interrupted — a press mid-animation goes from where it is,
never waits for the end ([Apple HIG](https://developer.apple.com/design/human-interface-guidelines/motion)).

## 7. Chrome 68 traps, each with its fallback

| Feature | Chrome | On Chrome 68, instead |
|---|---|---|
| `scroll-snap-type` | 69 | focus-driven `scrollIntoView({ block: 'nearest' })` |
| `env(safe-area-inset-*)` | 69 | a plain declaration first, the `env()` one after it: Chrome 68 drops the second whole and keeps the first (a TV has no notch) |
| `prefers-reduced-motion` | 74 | `[data-motion="reduced"]`, set by the Effects setting |
| `backdrop-filter` | 76 | a flat surface: `[data-fx-backdrop-filter="no"]` |
| `loading="lazy"` | 77 | `IntersectionObserver` |
| `clamp()`, `min()`, `max()` | 79 | `vmin` sizes, media queries; or a plain declaration before the one using them |
| `button` as grid/flex container | 83 | lay out a `span` inside it |
| WAAPI `.finished` | 84 | `transitionend` / `animationend` |
| flexbox `gap` | 84 | a grid, or margins |
| `content-visibility` | 85 | virtualize; `contain: content` |
| `:focus-visible` | 86 | `:focus` |
| `inset` | 87 | `top`/`right`/`bottom`/`left` |
| `aspect-ratio` | 88 | a height in the same unit as the width |
| View Transitions | 111 | an opacity/transform crossfade |
| `linear()` easing | 113 | precomputed keyframes |
| `scheduler.yield` | 129 | `setTimeout(0)` or a `MessageChannel` |
| `?.`, `??` and newer syntax | 80 | `build.target: 'chrome68'` lowers it (`missing-build-target`) |
| `flat` 69, `globalThis` 71, `queueMicrotask` 71, `Promise.allSettled` 76 | — | **the SDK's polyfills**, `@khimo/bli-app/polyfills`, imported first by `src/entry.ts` (Solid's runtime calls the first three on every write; every SDK entry imports them too). Never shim these in the app |
| `flatMap` 69, `Object.fromEntries` 73, `replaceAll` 85, `.at()` 92 … | — | plain loops, or a shim in the TV template's `src/tv/legacy.ts` (it starts empty: add only what a build names), imported right after the SDK's polyfills: the build lowers syntax, never an API. `bli-app:tv` §2 has the list and the grep |

## 8. Measuring

`/bli-app:verify` has a **performance** step. It runs in Playwright's
current Chromium, a TV app's included — not on Chrome 68 — with the CPU
throttled 4× through DevTools:

- the startup after a reload, once, at the tier the device profile chose:
  first contentful paint, the first control of the main screen, long tasks;
- at `data-tier` high and at low: the app's own motion for 2 s — up to 12
  controls drawn in flight and focus walking across the controls — traced
  for the main thread's paint, raster, style and layout time;
- at each tier and every viewport: the DOM size (`dom-size`) and the frames
  of a one-second scripted scroll;
- the built bundle, compressed: what `index.html` loads (the critical path)
  against a provisional 170 KB, and what the app imports later.

It **reports, it does not fail**: the budgets become gates once the real TV
and the slowest wall panel have given numbers. CPU throttling does not slow
the GPU, so **the run on the real TV is the authority**.

It runs on a Solid app exactly as on a React one, at `data-tier` high and
low, with the same rules (`animated-paint-property`,
`persistent-will-change`, `missing-tier-css`, `no-device-profile`,
`unvirtualized-long-list`, `timer-while-hidden`, `blank-loading-state`).
Run it as `/bli-app:verify`. Solid's mount is one
synchronous task that Chrome 68's Long Tasks API can miss, so read the
trace's longest task, not a count of long tasks.
