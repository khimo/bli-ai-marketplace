---
name: tv
description: Building a BeoLiving Intelligence Custom App for a TV — a panel declared `inputs: ["remote"]`, operated with the arrows, OK and Back, running on LG webOS 5 (Chrome 68), and offered by the gateway as a product's Home Control app. Use when creating a TV panel (`bli-app:new --tv`), moving focus with a remote, handling the Back key, laying out for a screen seen from the sofa, or when something works in a desktop browser and not on the TV.
---

# A BeoLiving Intelligence Custom App for a TV

A TV panel is an ordinary custom app — same SDK, same hard rule (HIP and
`/blgwpservices.json` only, see `bli-app:rules`) — with three extra
constraints: **no touch and no mouse, an old browser, and a viewer three
metres away.**

Start one with `/bli-app:new --tv <id> "<name>"` (Codex: *"create a
TV app …"*). It adds, on top of the normal template: `src/tv/focus.ts`,
`src/tv/SessionScreens.tsx` (sign-in and terms drawn for the TV),
`src/tv/SignOut.tsx`, `src/tv/keepAwake.ts` + `src/tv/keepawake.mp4` + `.webm`,
`src/tv/legacy.ts`, `src/tv/tv.css`, the tests, `inputs: ["remote"]` and
`build.target: 'chrome68'`. An existing TV panel takes the shared pieces with
`apply-tv.mjs <dir> --upgrade`. Each run records the plugin version and the
templates it placed in `.bli-custom-app-sdk.json` at the app's root — commit
it: the next upgrade writes a `<file>.template` beside a file the app changed
only when that template changed since.

---

## 1. What `"remote"` promises

`blapp.config.json` → `"inputs": ["remote"]` says the app is **fully operable
with the arrow keys, OK and Back alone, and runs on LG webOS 5 (Chrome 68)**.

The gateway publishes each app's `inputs` in `apps[]`. On a gateway with the
`capabilities.customWebApp` capability, a product's **Install Home Control
app** setting offers only apps declaring `remote`; choosing one makes the
product's remote *Home Control* button open the app at
`http://<gateway>/apps/<id>/`.

Declare `pointer` or `touch` as well only if it is also true.

**Whether an update refreshes `inputs` depends on the gateway's firmware.**
Firmware with the update fix reads them again from every bundle installed,
an update in place included. Older firmware may keep what it stored at the
first install: observed on such a gateway, an app first installed declaring
only `pointer` (or before the gateway read `inputs` at all) kept publishing
`"inputs": ["pointer"]` after an update whose `blapp.json` said
`["remote", "pointer", "touch"]`, while the same bundle installed fresh under
a new id was published with all three (inferred, not proved — proving it
means writing to the gateway). The effect is plain: the product's **Install
Home Control app** setting lists only apps declaring `remote`, so the TV does
not offer the app, and nothing says why. On such firmware an app that
**gained `remote`** must be **removed on the gateway and installed again**
(same id; its settings go with it). To see whether an
installed app is affected, run the read-only check, which reads `apps[]` from
`/blgwpservices.json` and compares each app's published `inputs` with its
`blapp.json`:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/custom-app-check-installed.mjs --box <address> --user <user> --password <password> <app-dir>
```

It writes nothing to the gateway. (Re-reading `blapp.json` on an update is
raised as a gateway item.)

---

## 2. Chrome 68: what the build catches and what it does not

| | caught by | |
|---|---|---|
| **syntax** newer than Chrome 68 (`?.`, `??`, class fields, `#private`, …) | `npm run bundle` fails, naming file:line:col | `build.target: 'chrome68'` lowers it first |
| **runtime APIs** (`globalThis` 71, `queueMicrotask` 71, `Array.prototype.flat` and `flatMap` 69, `Object.fromEntries` 73, `String.prototype.matchAll` 73, `Promise.allSettled` 76, `replaceAll` 85, `.at()` 92, `Object.hasOwn` 93, `structuredClone` 98) | **not the bundler** — the grep below, and `tv-verify` | shim it in `src/tv/legacy.ts`, imported first |
| **CSS** (flexbox `gap` 84, `:focus-visible` 86, `aspect-ratio` 88, `clamp()`/`min()`/`max()` 79, `inset` 87, `:is()`/`:where()` 88) | `test/tv.test.tsx` | use grid `gap` (fine since 66), `:focus`, padding-ratio boxes |

A runtime API or a CSS feature Chrome 68 lacks **parses**, looks right in a
desktop browser, and on the TV throws or silently does nothing. After every
build, check what the bundle names:

```bash
grep -o 'globalThis\|queueMicrotask\|\.flat(\|flatMap\|fromEntries\|\.at(\|replaceAll\|structuredClone\|matchAll\|allSettled\|hasOwn(' dist/assets/*.js | sort | uniq -c
```

Every hit must be guarded by a `typeof` check in the library, or shimmed.
`tv-verify` also checks this on the build it runs.

**Solid's runtime needs four of them, and the SDK owns those.** Solid 2's
scheduler queues every flush with `queueMicrotask`, its error path reads
`globalThis`, `@solidjs/web` flattens an array of refs with
`Array.prototype.flat`, and the SDK's own surface invites
`Promise.allSettled` (several commands, each its own outcome; Vite's
preload helper for a lazy `import()` calls it too). The SDK's polyfills,
`@khimo/bli-app/polyfills`, install each one only where it is
missing, in a form tv-verify's scan recognises. So the grep above finding
those four in a build is expected; tv-verify reports only what is neither
guarded nor shimmed.

**`src/tv/legacy.ts` starts empty.** It is for the app's own libraries: add
a shim there only when a build names something the polyfills do not cover
(`Object.fromEntries`, `.at()`, `replaceAll` …), and never re-shim one of
the four.

**The entry module has no JSX, and its order is the point.** Solid's
compiler hoists its `@solidjs/web` imports above a `.tsx` module's own, and
Solid's development build reads `globalThis` as it is evaluated: a polyfill
imported at the top of `main.tsx` runs after Solid, and Chrome 68 throws. So
`src/entry.ts` imports, in this order:

```ts
import '@khimo/bli-app/polyfills';   // 1. what Solid's runtime needs on Chrome 68
import './tv/legacy.js';                         // 2. the app's own libraries' needs (empty to start)
import { applyDeviceProfile } from '@khimo/bli-app/core';
import { start } from './main.jsx';              // 3. only DEFINES start(): nothing renders on import

applyDeviceProfile(document.documentElement);    // 4. data-tier & co. on <html>, before the first paint
start(document.getElementById('root')!);         // 5. render()
```

A module that rendered as it was imported would render before step 4.
`/bli-app:audit`'s `no-device-profile` asks about an entry that renders
before `applyDeviceProfile`.

The shims are **modules, never an inline `<script>`**: the per-app CSP has
no `'unsafe-inline'`, and the page would be blank.

The full table of Chrome 68 traps, each with its fallback (`scroll-snap`,
`env()`, `prefers-reduced-motion`, `backdrop-filter`, `loading="lazy"`,
`content-visibility`, WAAPI `.finished`, `linear()`, `scheduler.yield` …),
and what makes a TV draw smoothly — the device profile and its tier CSS, the
Effects setting (on webOS 5 the only reduced-motion switch), rings on a
`::after`'s opacity, timers paused while hidden, virtualized lists with the
remote's focus kept: `bli-app:ui` → `references/performance.md`.

**The terms have a cursor.** The panel mounts once the first publishing
document is in — or at once while the terms are pending, since a `451` holds
that document until they are accepted — so the panel's
`createRemoteNavigation` drives the terms. The template's fallback
(`TvWaiting`) calls it too, for the moments before the panel mounts. Never
mount two: the fallback, the sign-in and the panel are never on screen
together.

---

## 3. The remote

Facts, from LG's webOS TV developer guide (*Back Button*, *Magic Remote*):

| key | `keyCode` | |
|---|---|---|
| ← ↑ → ↓ | 37 38 39 40 | |
| OK | 13 | a focused `<button>` turns it into a click by itself |
| Back | **461** | its `key` reads `"Unidentified"`: **match on `keyCode`** |

- **Unhandled Back goes back in the page's history.** For an app opened at its
  root, that leaves the app. So Back must close what is open, and at the top
  level must be left alone — trapping it leaves the viewer no way out.
- **The Magic Remote is also a pointer.** Use real `<button>`s and the pointer
  works with no extra code; `createRemoteNavigation` focuses what the pointer
  hovers, so the highlight and the arrows never disagree.
- Holding Back is reserved by the system; **number keys are not available
  to apps on newer remotes** — LG's newer remotes have none at all. Design
  for the arrows, OK and Back only. A gesture on a number key (hold 9 to sign
  out) works with a keyboard, a keypad or an older remote, and nowhere else:
  **ask the author which remotes the app must work with before designing any
  key-based gesture**, and prefer one on OK (hold OK) or on a focused
  control, which every remote has.

### `createRemoteNavigation`

```tsx
createRemoteNavigation({
  onBack: () => {
    if (!open()) return false; // the TV's: leave the app
    setOpen(null);             // ours: close it
    return true;
  },
});

<button type="button" onClick={...}>…</button>                    // reachable: any focusable element is
<button type="button" data-nav-default="">…</button>              // focused first
<div role="dialog" aria-modal="true" aria-label="…">              // traps focus while open
  <button type="button" data-nav-back="" onClick={close}>Cancel</button>  // Back presses this
</div>
```

**Every focusable element is navigable** — buttons, fields, links,
`[tabindex="0"]`, `[data-nav]` — unless disabled, `tabindex="-1"`, or inside
`[hidden]`/`[aria-hidden]`/`[inert]`. So a native control is reachable with no
attribute at all; what is *not* reachable is a clickable `<div>`, which
`test/remote.test.tsx` refuses on every screen listed in its `SCREENS`.

Mount it **once**, at the top. It:

- focuses `data-nav-default` (else the first `data-nav`) on mount, and again
  whenever the focused element disappears — **a screen with nothing focused
  ignores the remote**, and shows no cursor;
- moves by **where things are drawn**, not DOM order: an element in line wins
  over a nearer one off to the side;
- keeps focus inside the topmost `role="dialog"` / `data-nav-scope`, and on
  close returns it to what opened the dialog;
- in a dialog, Back presses its `data-nav-back` button (Cancel, Close) before
  `onBack` is asked;
- in a text field, left/right move the caret and only leave at an end; OK
  opens the TV's on-screen keyboard;
- a focusable scrolling box (the terms) scrolls with up/down before focus
  moves on;
- asks for window focus when the document lacks it — inside the TV's
  Home Control frame, no key arrives otherwise;
- takes Escape and Backspace as Back, for development on a desktop.

Test it with rectangles: jsdom lays nothing out, so every element is 0×0
there. `test/tv.test.tsx` shows how (`getBoundingClientRect` per element).

---

### OK shows it was pressed

OK on a control gives it a brief, quiet give — `.is-pressed` from
`src/press.ts` (keydown Enter / keyCode 13 on the focused control, released
on keyup), drawn in `tv.css` after the focus scale so it wins while held:
`scale(0.98)` and `brightness(0.86)`, 140 ms ease-out; a shade only with
reduced motion. The Magic Remote's click gets the same through pointerdown.
`tv-verify` holds OK on every control of every screen and fails one that
does not change — unless the README's "App rules on top of the design
defaults" quotes the developer exempting it (`bli-app:ui` §0a).

### Asking first, as the installer said

A scene the installer marked **Confirm** (`hints.confirm`) opens a question
before it runs — "Run Exterior?" — whose **Cancel** is `data-nav-default` and
`data-nav-back` (focus starts on it, Back cancels), with **Run** below it. The
tile carries no label for it: the question says so when OK is pressed
(`bli-app:ui` §0c). A scene without the hint runs on OK, with no
question. A resource marked "On camera view" (`cam`) is offered in the
camera view's bar, and keeps its Confirm. Exceptions only as the user wrote
them (`bli-app:publishing` §6); `/bli-app:verify` presses every scene with
the remote's keys and fails a mismatch.

## 4. Ten-foot layout

- **Size in `vmin`**, not px. The TV browser's CSS viewport is not the
  panel's pixel count, so px sizes come out tiny or huge.
- **Never a `vw` box holding `vh` content.** The app is installable on
  computers and phones too, and the two agree only on 16:9: tv-cameras'
  sign-in card was `34vw` wide and its fields `7vh` tall, and in a 1215×1190
  window the fields and buttons stuck out past the card. Everything in
  `vmin` — type, controls, boxes, gaps — scales together at any shape, and on
  16:9 `1vmin` is `1vh` and `1vw` is `16/9 vmin`, so the TV is unchanged
  (`34vw` → `60.4444vmin`). Chrome 68 has `vmin` but no `min()`/`max()`/
  `clamp()`, so a box is capped with `max-width: 100%` of a grid column of
  definite width (`grid-template-columns: 100%` — an `auto` column grows to
  the box and caps nothing); a grid child gets `min-width: 0`; text may wrap.
  A row that scrolls is `overflow-x: auto` with its scrollbar hidden, not
  `overflow: hidden`: a finger or trackpad must reach the tiles past the edge.
- **Check it at several window shapes**, not only 1280×720: `/bli-app:verify`
  lays every screen out at 1920×1080 and 1280×720 on Chrome 68 and at
  1200×1200, 1366×768, 820×1180 and 390×844 as well, and fails anything that
  sticks out of the window or out of a box that paints or clips.
- **Keep a safe margin** (`5vmin 8.8889vmin` in the template — `5vh 5vw` on
  16:9): TVs crop the edges. Everything drawn lies inside 5vmin of every
  edge — only a full-bleed background or a video reaches them — and
  `/bli-app:verify` fails a box that reaches into the margin at the two TV
  sizes. A card centred in the margins must fit the 90vmin between them
  with all it can show: the template's sign-in card, with Keep me signed in
  and an error line, does.
- **Focus is the cursor.** Draw it big — a thick ring and a slight scale —
  on `[data-nav]:focus`. Leave room around rows so the ring is not clipped:
  padding inside the row, never a negative margin (one sticks out of the box
  that paints, and `/bli-app:verify` fails it).
- **Few, large targets.** Rows of tiles the arrows can walk; no hover-only
  controls; no text input unless there is no other way.
- **Text the viewer can read from the sofa**: ~2.5vmin body, ~3.5vmin titles.

## 5. Media on a TV

The CPU is weak and the connection count is small.

- **Keep the TV awake.** LG's rule (webOS TV guide, "Screen Saver"): the
  screen saver starts after a few minutes without a key press, and the only
  thing that holds it off is a video playing **full screen** — covering 100%
  of the viewport at 0,0, with no `transform`, `border` or opacity on it. There
  is no API; `navigator.wakeLock` is not supported; DOM activity (a clock,
  refreshed snapshots, MJPEG) does not count; a hidden or 1×1 video does not
  count. `createKeepAwake()` (called first thing in `App`) therefore plays a
  muted, looping clip fixed at 0,0, 100% × 100%, at `z-index: -1` — beneath
  `body` and `#root`, which must paint an opaque background over it (tv.css
  does). When the app plays a full-screen video of its own, the clip stops and
  releases its source (a TV has few decoders); a video in a tile does not
  count, so the clip keeps playing. Never style the clip, and never give the
  app a transparent root. **Measured on an LG webOS 5 TV**, inside the B&O
  Home Control frame: the clip so placed — covered by the app's opaque
  background, muted, looping — holds the screen saver off; the same clip in a
  64×64 corner at opacity 0 does not.
- **The clip is 64×64, and that matters.** Measured one clip at a time on an
  LG webOS 5 TV: no 16×16 clip ever played (5 or 30 fps, with or without
  audio), so the screen saver came; every clip from 64×64 up played. Picture
  size is the only thing that mattered; LG's media pages list maximums only.
  The template's clips (`src/tv/keepawake.mp4`: H.264 Constrained Baseline
  3.0, 29.97 fps, video only, 2.3 kB; and its VP8 WebM twin for a Chromium
  without H.264) are 64×64. Test a clip on a TV one at a time: a TV has very
  few hardware decoders, and clips played together starve each other.
- **The clip is imported, never addressed by a fixed name.** The gateway
  serves an app's files with a ten-year cache and revalidates only
  `index.html`: a clip under a fixed name (`public/keepawake.mp4`) stays
  whatever a TV loaded first, and a new clip never reaches it. Imported
  (`import clip from './keepawake.mp4?url'`), the build names it by its
  content. The template's `vite.config.ts` keeps audio and video out of
  inlining (`build.assetsInlineLimit`), because Vite would turn a 2 kB clip
  into a `data:` URI, which the per-app CSP refuses for media.
  `apply-tv --upgrade` removes the 16×16 clips 3.1 shipped from `public/`,
  moves an app's own clip from there to `src/tv/`, and adds the
  `assetsInlineLimit` line (or prints it, on a Vite older than 5.4).
- **Tiles show snapshots** refreshed every few seconds
  (`camera.snapshotUrl(tick())`, with `createTick(5000)` from the template's
  `App.tsx`, which stops while the page is hidden), never a stream per tile.
- **Stream only the camera the viewer opened, with `LiveCamera`**
  (`src/media/LiveCamera.tsx`, used by the template's camera view). MJPEG at
  once; if the camera streams RTSP, HLS starts underneath — natively where
  webOS says it can (`canPlayType`), else hls.js, imported only then and
  pinned at 1.7.4 for Chrome 68 — and takes over at its first presented frame
  (`timeupdate` past 0: Chrome 68 has no `requestVideoFrameCallback`). The
  MJPEG is then closed, which matters doubly here: the TV has few
  connections, and HIP needs one. HLS that fails or never starts leaves the
  MJPEG; a failed MJPEG becomes snapshots. Full screen, its video is the
  app's own full-screen video, so the keep-awake clip lets go. On Chrome 68
  without H.264 (the open-source build) hls.js loads, cannot play, and the
  MJPEG stays — verified; native HLS on a real set is not yet watched.
  Details: `bli-app:resources` → `references/cameras.md`, "Live view".

## 6. Before shipping

- `npm test` — remote navigation, Back, the Chrome 68 CSS check, and every
  screen in `test/remote.test.tsx`'s `SCREENS` (add each new screen there).
- `npm run bundle` — the Chrome 68 syntax gate.
- The runtime-API grep in §2 (tv-verify reads the build for the same list).
- **`/bli-app:verify`**, which runs `scripts/tv-verify.mjs`: the real build in
  **Chrome 68**, inside a `file://` frame as the TV shows it, with a webOS
  User-Agent and the gateway's CSP, against bli-mockup. With the remote's keys
  only it signs in (types demo / demo, OK), checks every screen — focus at
  start, every control reached with the arrows, focus visible and a focus
  ring on every control, also with a command in flight, the keep-awake clip
  reaching `playing` with its `currentTime` advancing — restarts and
  must still be signed in, opens and cancels the sign-out with Back, signs
  out, and in a second run reads and accepts the terms. It needs **Node
  22.12 or newer**, as the app itself does (Solid's compiler and its Vite
  tooling; tv-verify drives Chrome over Node's built-in WebSocket). Get
  Chrome 68 once:

  ```bash
  mkdir -p ~/.cache/chromium68 && cd ~/.cache/chromium68 && \
  curl -fLo chrome-linux.zip https://storage.googleapis.com/chromium-browser-snapshots/Linux_x64/561732/chrome-linux.zip && unzip -qo chrome-linux.zip
  ```
  The clip check cannot prove the TV plays the clip: Chrome 68 on a computer
  decodes even a 16×16 clip in software, where a TV's hardware decoder
  refused it. Only the TV proves that.
- **Then on the TV.** Nothing above replaces opening it on webOS: install the
  `.blapp`, choose it as the product's Home Control app, press Home Control.
  When the TV runs something other than what you expect, first ask which
  version it runs (What's new, or the gateway's admin page).

## 7. Signing in and out on a TV

(And what changed: `TvWhatsNew`, beside the title, opens the changelog; after
an update it opens by itself once, "Got it" focused, and OK or Back closes it.
It reads the changelog the gateway publishes for the app (`apps[]`
`changelog`, passed as `published={publishedChangelog({ isLoading:
bli.isLoadingIndex(), index: bli.index }, '<id>')}` with `bli = useBli()`),
else the one the bundle names in `index.html` (`<meta
name="bli-changelog">`), and `./CHANGELOG.md?v=<version>` only on the Vite
dev server — never a fixed name in a build: the bundle ships the changelog
as `changelog.<hash>.md`, because the gateway caches an app's files for ten
years.
It is a dialog like the others: focus stays inside, and the text above "Got
it" takes Up, so a long changelog scrolls. Its `.tv__whatsnew` rules assume
the template's flex header — `.tv__header` a flex row with the title first —
and sit the control beside the title with margins. An app whose header is
laid out otherwise (a grid, a bar of cells) places `.tv__whatsnew` itself, in
its own rules.)

- **The session screens are the app's**, not the SDK's tablet dialogs:
  `BliApp login={(auth) => <TvSignIn …/>} terms={(terms) => <TvTerms …/>}`.
  The logic (cookies, the 401 that must never reach the browser, the 451)
  stays in the SDK; the look is the app's, to the design bar in
  `bli-app:ui`. Restyle `.session*` in `tv.css`; keep the structure: user
  name, password, Keep me signed in, Sign in, Request access, with **Request
  access focused first** (`data-nav-default`). Most viewers have no account
  and press only that; up reaches the fields. With no Request access the
  user name takes focus first. After a refused sign-in or a failed request,
  focus stays where the viewer left it, so do not re-mount the form while a
  sign-in runs. tv-verify checks where the screen starts.
- **Keep me signed in is on by default on a TV** (`BliApp keepSignedIn` in
  `App.tsx`): a TV is signed in once and left signed in. It is a
  `<button role="switch" aria-checked>`, so OK toggles it like any button,
  with the focus ring and press feedback. The SDK remembers the sign-in for
  every app on the gateway and uses it at the next cold start. Sign-out
  forgets it. An app made before this has no switch: add it from the
  template's `SessionScreens.tsx` and pass `keepSignedIn`, or the TV keeps
  asking for the password whenever its session ends.
- **Every app can sign out** unless its author asked for none: a small mark
  at the edge of the safe margin (`SignOutButton`), which opens a question
  whose Cancel holds focus and is `data-nav-back`. Signing in again on a TV
  means typing a password with a remote, so it always asks.
