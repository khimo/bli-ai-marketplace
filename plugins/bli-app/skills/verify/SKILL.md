---
name: verify
description: Prove a BeoLiving Intelligence Custom App works — the real build, in a real browser per declared input (Playwright for touch and pointer, Chrome 68 for a TV remote), signed in against bli-mockup, with the app's own requirement checks
argument-hint: "[panel-dir] [--no-sign-out]"
allowed-tools: Bash, Read, Write, Edit, Skill
---

Verify a panel end to end. This is the self-check that comes after the unit
tests are green and before you tell anyone the app is done. A green `npm test`
says the components behave in jsdom; this says the **built** app signs in,
talks HIP, meets its requirements and can be driven with the input it
declares, in the browser that will run it.

Target: **$ARGUMENTS** — the panel directory (default: the current one).
An app without a sign-out control needs its author's written, dated entry in
the README under "App rules on top of the design defaults":
`- **the app** · \`sign-out\` · <none, or how it signs out instead>` with their
words quoted. `--no-sign-out` without that entry is refused, and is not needed
with it. Say so in the report.

Load `bli-app:testing` (§8) first; for a TV app also `bli-app:tv`.

## 0. Prerequisites (once per panel)

- **Node 22.12 or newer**: the app's build compiles with Solid's compiler
  (`bliSolid()`), which needs it; a TV app's Chrome 68 run (`tv-verify`)
  also drives the browser over Node's built-in WebSocket. Both scripts check
  first and stop with what to switch to, but only for the lower floors they
  share with the React edition (20.11, and 22 for a TV app). FIXME: verify
  checks Node 20.11, not the Solid floor; between 20.11 and 22.12 it starts
  and the app's own build then fails.
- **bli-mockup in `vite.config.ts`.** The panel template has it. An older
  panel does not: add it as the template does (see `/bli-app:update`).
  Without it the script stops and says so.
- **Playwright**, for `touch` and `pointer`, and for a TV app's checks:
  `npm i -D playwright@~1.63.0 && npx playwright install chromium`.
- **Chrome 68**, for `remote`: see `bli-app:tv` §6 for the one-line download
  to `~/.cache/chromium68/`.

## 1. Write the requirement checks — before you run anything

Every requirement the app's author stated is a file
`verify/<name>.check.mjs` in the panel.

An app with content or multiroom adds a check for each of these that it can
reach on its own screen. Find the controls by their names in the app, so
the check stays reliable:
- a provider whose page answers `unsupported` shows its own state, not
  "Nothing found";
- an add that queues nothing says so;
- a leader is never offered "leave";
- only compatible targets are listed.

Use `reconfigure(document)` to serve the house you need. What the app cannot
show is for the reviewer: `bli-app:reviewer` checks it by hand.

```js
// verify/gate-asks-first.check.mjs — "Porton asks before it opens the gate"
export default async function ({ page, act, frames, problem, note }) {
  const gate = page.getByRole('button', { name: /porton/i });
  await act(gate);                                   // a click or a tap, as the input is
  const dialog = page.getByRole('dialog');
  if (!(await dialog.isVisible())) return problem('Porton fired without asking');
  if (frames.sent.some((l) => l.startsWith('c ') && l.includes('Porton'))) problem('sent before confirming');
  await act(dialog.getByRole('button', { name: /open/i }));
  note('asked first, then fired');
}
```

One file per requirement, named for it. They run signed in, on the main
screen, once per declared input, against the mockup's house (the app's
`src/demoHouse.ts`).

**A check reads the state it starts from; it never assumes the house as
the demo seeds it.** The steps before the checks press every control, so
"B is unlinked" or "the volume is 34" may already be false: read what is
shown (which cards are where, the levels) and work from either state.

What a check receives:

| | |
|---|---|
| `page` | the Playwright page |
| `input` | `pointer`, `touch` or `remote` |
| `act(locator)` | a click, a tap — or for `remote` focus + OK, which fails if the control cannot take focus (a remote cannot land on it) |
| `press(dir)` | an arrow key: `'left'`, `'right'`, `'up'`, `'down'` |
| `back()` | the remote's Back, keyCode 461 as webOS sends it |
| `frames` | `{ sent, received }`: the HIP lines |
| `origin` | the mockup's origin, e.g. `http://127.0.0.1:41703` |
| `reconfigure(document?)` | announce a new configuration revision (optionally a new house); resolves `{ revision }` |
| `pushState(address, params)` | change a resource's state from the gateway's side, as a wall switch or another panel would: `pushState('Main/Living/DIMMER/Lamp', { LEVEL: 40 })`. bli-mockup sends it as state to every connection subscribed with `f` — the app's — and resolves `{ sent }`, the number of connections. Rejects for an address the house does not have. Needs an SDK with `/__bli-mockup/push-state` |
| `restart()` | a gateway restart under the open app: bli-mockup ends every session and closes every HIP socket, keeping the accounts; resolves `{ sessions, sockets }`. The app must come back by itself — push a state after it and look for it on screen, so the link is proved back and not only the picture. Until the link is back, Chrome's line for each refused HIP handshake (`WebSocket connection to '…/ws/hip' failed: HTTP Authentication failed; no valid credentials available`) is expected and not counted; that line with the link up counts. |
| `out` | the report directory (`--out`) |
| `shot(name)` | a screenshot of the page into `out`, named for the input and `name`; resolves the path. Never write screenshot paths by hand |
| `problem(text)`, `note(text)` | fail the check / say what was seen |

**A TV app (`remote`) needs no change to its `inputs` to have its checks
run.** They run in Playwright's Chromium, signed in, with the remote's keys:
the checks are Playwright-shaped (`page.getByRole` …), which raw DevTools on
Chrome 68 cannot honour. Everything else about a TV app — reach, Back, focus,
the screen saver, sign-out, the terms — `tv-verify` proves on Chrome 68
itself. So a TV app needs Playwright too once it has checks. Every action is echoed back as state, so a check can
press a light and then look for it shown on. **The state goes only to
connections subscribed with `f`** — the app's; a HIP connection a check
opens itself and only sends commands on gets the answer (`e OK c …`) and no
state. To prove the app follows a change it did not make, use `pushState`. A requirement that cannot be
checked in a browser (it needs the real TV, a real camera) is listed in the
report as **not verified**, never silently dropped.

## 2. Run

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/custom-app-verify.mjs <panel-dir> --out <panel-dir>/verify-report
```

**A run takes about eight minutes** (more with a TV's Chrome 68 pass). Run it
in the background with no time limit and wait for it to finish; **never wrap
it in `timeout`** — a run killed at 590 s left an empty log and nothing to
read.

It builds the app, serves it under `/apps/<id>/` with the gateway's
Content-Security-Policy and bli-mockup, and for each declared input:

| step | what fails it |
|---|---|
| install | once per app, on the build made as the bundle ships it (the app's own `@khimo/bli-app-bundle` writes the manifest and tags in): any refusal of the bundler (missing or wrong-sized icons, a colour that is not one, a bundler older than 0.3.0); any reason the full Chromium lists (`Page.getInstallabilityErrors`, e.g. `no-manifest`, `manifest-missing-suitable-icon`); Chromium reading no manifest, or another than the page links; a CSP violation, or the manifest or an icon failing to load as an image. Skipped only with the developer's written `installable` entry, and says so. Passing here is on `127.0.0.1`, a secure context: on a gateway at `http://<address>` Chrome, Edge and Android offer no install (HTTPS needed), and the note says so |
| sign-in | no sign-in screen; demo / demo refused |
| main | an exception, a console error, a CSP violation, a request outside the CSP list, no answer to the state query. Two failed loads are expected and not counted: a 451 (the terms), and a 404 for `/hls/` when bli-mockup has no stream — a live view then stays on MJPEG, and a note says so (`BLI_MOCKUP_HLS=<dir>` gives it one). Nor is a refused HIP handshake while the SDK recovers its link after a gateway restart (a HIP link that was up closed, and none has carried a frame since): that exact line, for `/ws/hip` only |
| targets | a control under 44 px (touch) or 24 px (pointer), on either axis. Touch is measured where fingers meet it: at the tablet the profile opens at (1180×820) and at the phone, 390×844 — a size in `vmin` shrinks with the window, and a control that is 44 px on the tablet can be 42 px on the phone |
| controls | every control pressed once: a command that matched nothing (`e OK c … 0`), one never acknowledged, a dialog that does not close, a press that throws or signs out |
| press | a control whose look does not change while held down — unless the README's "App rules on top of the design defaults" quotes the developer exempting it. Pointer and touch: each press is down, then up on the same point (the click — never released elsewhere, which would click a common ancestor no person touched); touch uses trusted touch events. While held a control may send only the first half of a press-and-hold (a different command to the same resource follows on release, e.g. PRESS → RELEASE, RAISE or LOWER → STOP), or a press command its resource declares — with or without a release half: a BUTTON declaring only PRESS sends it on the press); a plain action sent on the press, or on the press and again on release, fails. Remote: OK held, in tv-verify on Chrome 68 |
| in flight | once per app, in a session of its own (a TV app's with the remote's keys): every control on the main screen is pressed once — through its dialog's action when it asks first — with the gateway's answer and the state it pushes held in the page. The control itself (or its own button, never a container) must carry `data-intent` and `aria-busy="true"` from the press; must keep them for 2 s while what confirms the command stays held — the state it asked for, as the app's own SDK names the command's intent (`deriveOptimistic`), with the answer let through; else the answer itself (a scene's FIRE) — so one drawn on a timer fails; and must carry neither once all is through — `bli-app:ui` §0d. Controls that read the same are judged one by one ("Lamp (2 of 2)"); one the app redraws as a new element is found again. The failure names the control, what was held, which attribute was missing, gone (and when) or did not clear, and where the templates show it. Exempt only by the developer's written request: an `` `intent` `` entry in the README's "App rules on top of the design defaults", the control's label in bold as drawn, their words quoted with who and the date. Every control is judged or listed as not judged, with why; when none could be judged the step is NOT VERIFIED in the summary, not PASS (the exit code is unchanged) |
| hints | a command that ran at once though its resource publishes `hints.confirm`, or asked first though it does not — with no quoted authorization in the README's "App rules on top of the published hints" (TV apps too, with the remote's keys). Checked twice: as published, then with `hints.confirm` inverted in the mockup's document on every BUTTON and MACRO a control reached (the only types the admin offers Confirm on), so an app that asks by name, or never asks, is caught under the value it does not happen to agree with |
| checks | any `verify/*.check.mjs` that calls `problem()` or throws |
| multiroom | once per app, when the house has two or more multiroom products: the house is served again with one of them moved to another multiroom type family (its `configuration.multiroomTypes` set to `verify:other-family`), and every control on the main screen, and every control it opens, is pressed once. Two products link only when their published `multiroomTypes` share a type; bli-mockup drops a `LINK`, `EXPAND`, `Expand` or `Link to source by id` between products that share none, as the gateway refuses it, and so drops a `MULTIROOM_TYPE` both do not publish. Each drop fails the step (`command dropped … share no multiroom type`): the app offered a target its `createMultiroom()` plan says is unavailable. The original house is served again afterwards. A house with fewer than two multiroom products notes so |
| every step | a command the gateway would acknowledge and drop: one missing a declared argument, or carrying a value its declared type refuses (an enum value the resource does not declare). The gateway answers `e OK c … 1` and runs nothing, with no error anywhere; bli-mockup checks the same, as the gateway does (the play-queue, content and multiroom commands — `ADD_ITEM`, `LINK`, `SET_INDEX`… — whose arguments are all mandatory, and every command when the house publishes `specs`) and the step fails, naming the command and what was wrong. An `ADD_ITEM` `PROVIDER_TYPE` the product publishes it plays (`contentProviderTypes`, a source's `providerTypes`) is accepted beyond the standard list, as the product's driver accepts it. NOT VERIFIED on an SDK older than the one with `/__bli-mockup/rejected` |
| live camera | only when the mockup serves HLS (`BLI_MOCKUP_HLS=<dir>`, the app's `vite.config.ts` passing it as `hls`): the camera on the main screen, or the view a control labelled exactly as a published camera opens, must hand over to HLS; then the mockup closes its HLS muxer for 8 s, as the gateway's mediamtx does when a camera reconnects (every playlist and blocked reload answered 500, then a new muxer numbered from 0, which answers a stale `_HLS_msn` 400), and the view must go back to the MJPEG and then hand over to HLS again — a failed HLS that is final fails, with the timings. Twice: with the browser's own HLS player (Playwright's Chromium has one), and with hls.js in a session where the browser says it has none, as Firefox. The mockup serves HLS as mediamtx 0.23 does: `index.m3u8` naming `stream.m3u8`, a live window with blocking reloads and delta updates. Then both players again, each in a session of its own, with the mockup serving HLS as mediamtx 1.21.1 and later (sessions carried as `?session=`; a closed muxer answers 404, and keeps answering its sessions 404 after it reopens). A 404 on `/hls/` while the muxer is closed is expected noise; a 401 never is. Under 1.21, once the view is on HLS again, the mockup forgets every HLS session — what mediamtx does to one unused for 30 s — so the next request is a 401 while the gateway session is fine: the view must go back to the MJPEG and then to HLS again (one that takes the 401 for a sign-out stays on MJPEG and fails); that 401 is expected noise. Every one of these steps sets the mockup's mediamtx itself before its page loads — 0.23 included, whatever `BLI_MOCKUP_MEDIAMTX` started it as — is labelled with the mediamtx the mockup confirmed serving, never the one asked for, and puts back what it served afterwards; one the mockup cannot confirm is NOT VERIFIED |
| what's new | no "What's new" control on the main screen; pressing it opens no dialog; focus is not inside the dialog; it does not close (the remote: OK, then Back after opening it again; otherwise its own button); focus is not back on the control after it closes. The dialog is laid out like any screen (below). Every browser is fresh, as a fresh install is, so What's new does not open by itself over the screens being judged |
| configuration | a new configuration revision is announced over HIP and the app never reads `/blgwpservices.json` again |
| restart | a reload asks for the password again |
| sign-out | no Sign out control (unless the README's written `sign-out` entry says none, or another means); it does not land on the sign-in |
| terms | the mockup asks for the terms first and no dialog appears, or HIP never comes up after Accept |
| performance | **nothing: it reports, it never fails** (the line reads `REPORT`). Once per app, last, in Playwright's current Chromium (a TV app's too, not Chrome 68), at 4× CPU through DevTools: the startup after a reload, once, at the tier the device profile chose (first contentful paint, a control of the main screen, long tasks); then at `data-tier` high — where every device starts — and low — where a slow one steps down to: the app's own motion for 2 s (up to 12 controls drawn in flight, focus walking) traced for the main thread's paint, raster, style and layout; and at every viewport of the layout matrix the DOM size — over Lighthouse's limits, 800 elements (warning) and 1,400 (error), it is reported as `dom-size` — and the frames of a one-second scripted scroll of the tallest scrolling box (p50, p95, frames over 50 ms); and the build's compressed JavaScript and CSS: what `index.html` loads (the critical path) against a provisional 170 KB budget (web.dev's default for critical-path resources), and what the app imports later. A measurement that throws is a `NOT MEASURED` note, never a failure, and the steps after it still run. The budgets become gates once the real TV and the slowest wall panel have given numbers. **CPU throttling does not slow the GPU, so the run on the real TV is the authority**: the report says so, and so must yours. `bli-app:ui` → `references/performance.md` |
| layout | the sign-in, the main screen, What's new, the sign-out question and the terms, each laid out at 1920×1080, 1280×720, 1200×1200, 1366×768, 820×1180 and 390×844 (a TV app is installable on computers and phones too; a remote-only app's screens in Playwright's Chromium, and the two TV sizes on Chrome 68 in tv-verify): a visible element sticking out of the window sideways, or out of the nearest box around it that paints (a background, a border) or clips, by more than a pixel; a page that scrolls sideways. Content of a scrolling row may run past the edge. Read with transitions at rest, so a focus scale easing back is not overflow. Each finding names the element, the box and the size; siblings out of the same box are one finding. A screenshot per size: `<screen>-<width>x<height>.png`; on the main screen each waits for the live camera to paint (as tv-verify judges it, up to 20 s), so the design review sees the picture, and one that never paints is said in the report rather than shot black |

With `"remote"` it runs `tv-verify.mjs` too: first the build itself, every
script read for a runtime API newer than Chrome 68 (`flatMap`, `flat`,
`Object.fromEntries`, `matchAll`, `replaceAll`, `.at()`, `globalThis`,
`queueMicrotask`, `Promise.allSettled`, `structuredClone`, `Object.hasOwn`)
that the code neither guards with `typeof` nor shims — each throws on the
TV; then Chrome 68 in a TV's `file://`
frame, signing in by typing and pressing OK, reaching every control with the
arrows, every focused control showing a ring (an outline, a box-shadow with
a size, or a border that lights) — and still showing it with a command in
flight (`data-intent`), which a `tv.css` section written in tokens the app
does not define loses — and saying so with a PASS line and its counts, as
it does for where focus starts; every screen at 1920×1080 and 1280×720
inside the 5vmin overscan margin a TV crops (a full-bleed background or a
video excepted; the same margin is checked in Playwright for a TV app at
those sizes), What's new opened with OK on its control, closed with OK
and with Back, focus back on the control — Back closing dialogs, a video playing full screen so webOS does not
start its screen saver (`createKeepAwake`) with the app painting over that clip
(an opaque `#root`, or `html` and `body` both — `body` alone does not hide it), a live camera showing a picture (one on the main screen, else the view OK opens on a control labelled exactly as a published camera — never one whose name another resource shares — closed again with Back: a playing video with dimensions, or a decoded picture of more than one colour that is not the blank — and the screen itself, sampled in a screenshot clipped to the camera's box, shows more than one colour and is not nearly all black, so a frame that decodes but is covered or never drawn fails, saying both (`live-camera-on-screen.png`); anything else fails, as the mockup's MJPEG is always a picture, but pixels it cannot read or no camera to reach, which are NOT VERIFIED), a restart keeping the session, the
terms read and accepted with the remote.

A Solid app is verified exactly as a React one: the same steps, the same
mockup, the same performance step at `data-tier` high and low, and the same
Chrome 68 scan, which sees the SDK's polyfills (`globalThis`,
`queueMicrotask`, `Array.prototype.flat`, `Promise.allSettled`, imported first
by `src/entry.ts`) as shims. The scripts refuse a React app, naming the React
plugin.

Exit 0 only if everything passed; the performance report never changes it.

## 3. Look at the screenshots

They are in the `--out` directory. Read every one. Checks prove behaviour, not
design: hold each screen to `bli-app:ui` → "The design bar" — the style the
author asked for, executed without a flaw — at every size of the matrix, not
only the first. Fix what falls short and run again.

## 4. Loop

Fix → `npm test` → this command, until every line is PASS. Do not edit a check
to make it pass unless the requirement itself was misread — and then say so.
Do not commit between rounds unless the user asks: leave the changes in the
working tree and say so.

## Report

- every line of the output, PASS or FAIL, with the failing detail;
- the requirement checks, one per requirement, and any requirement **not
  verified** and why;
- the screenshots you reviewed and what you changed after looking;
- the performance report as numbers (startup, DOM size, frames, bundle),
  each over-budget line, and that the real TV is the authority;
- for a TV app: what still needs the real TV (the screen saver, the
  on-screen keyboard, the Home Control frame on the actual set, and how
  smoothly it draws).
