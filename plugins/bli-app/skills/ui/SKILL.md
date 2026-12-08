---
name: ui
description: The visual and interaction grammar for a BLI panel — tiles, controls, gestures, provenance, layout, accessibility. Use when drawing anything: a resource tile, a slider, a modal, a column layout, an icon, an empty state, or when text overflows its tile, a grid pushes the page sideways, a gesture also fires a click, a control lies about what the device is doing, or a screen is slow or janky on a TV.
---

# Drawing a panel

A BLI panel is usually a **wall panel** before it is a web page: a fixed
display, a thumb, and nobody sitting down to read it. That single fact decides
most of what follows.

The SDK ships no components and no stylesheet, deliberately — it describes, the
app renders. So these are the app's rules, and every one of them exists because
something was wrong and was measured.

**Read "The design bar" (§0) before drawing anything.**

Copy-ready tokens: `references/tokens.css`.
Layout recipes (three resizable columns, stacked, header picker):
`references/layout-recipes.md`.
Rendering performance — the device profile, the tier CSS, the startup gate,
virtualization, images, motion tokens, the Chrome 68 traps:
`references/performance.md` (§10).

**The owner's rules, and the three a house screen gets wrong (§11)** apply
to every Solid app and template: read them with §0. Worked recipes, each
from a real app, under `references/recipes/`:

- `motion-and-tiers.md`: motion by tier, the dialog's motion, a capped
  origin hint;
- `queue-clear.md`: the play queue's Clear;
- `row-action-icons.md`: action icons on a row;
- `room-music.md`: a room's music, every renderer the same row;
- `house-global-scenes.md`: the house bar holds the global scenes (§11a);
- `camera-view-bubbles.md`: bubbles over a camera (§11b).
- `device-groups.md`: a device-group card's five rows and its one opener (§11c).
- `slider-ends.md`: a level bar's last 24 px at either end set its min and
  max, the middle 1..99; a group bar tapped there is absolute; a volume
  never snaps.
- `state-pie.md`: a set whose members differ (colours, on/off, modes) shows
  its mark as a pie, a slice per state as wide as its share; SVG, for
  Chrome 68.
- `assistant-one-spot.md`: the assistant button on one spot of the viewport
  across every screen, and how a full-screen layer keeps it there.
- `assistant-chat.md`: the assistant's chat: messages queue, each on the view
  it was asked on; what a reply changed leads its row, and every setting the
  device declares is in the open one.
- `glass-over-image.md`: every bar or bubble over a picture is the same dark
  glass (blur that dims, never lightens; a dark flat tint on Chrome 68 and
  the low tier), opted into with `.glass--over-image`.

The snippets in this skill are Solid 2.0: `class`, lowercase attributes,
`<For>`/`<Show>`, every live value read where it is drawn (a component runs
once). The SDK's primitives: `bli-app:sdk` →
`references/primitives.md`.

---

## 0. The design bar

What the author asked for is the brief: their colours, their mood, their
words ("minimal", "warm", "like the B&O app"). Your job is to execute **that**
style without a flaw — not to impose a house look, and not to ship a stock
form because it works.

- **Restrained, not plain.** One typeface family, two or three weights, one
  accent used sparingly (the eyebrow, the focus ring, the primary action).
  Generous space; a clear hierarchy (eyebrow → title → body → actions).
- **Nothing default-looking.** No browser-grey inputs, no unstyled buttons,
  no system-blue focus ring, no fields glued edge to edge. Every state is
  designed: focus, disabled, error, waiting, empty.
- **Not fancy.** No gradients for their own sake, no glass, no motion that is
  not feedback. Luxury is precision: alignment, rhythm, contrast that reads.
- **Not recommended: a card whose only accent is a coloured left edge.** It
  is the stock dashboard look and says little about what matters. Build the
  hierarchy from type, spacing and a quiet surface tone, and put the accent
  on the content that carries meaning (the value, the active state). If the
  author asks for a left edge, draw it — this is advice, not a rule.
- **The first screen counts most.** Sign-in and the terms are the first thing
  anyone sees; they carry the app's design, not the SDK's fallback.
- **Check it on the screenshots** `/bli-app:verify` writes, not in your head.
  If you would not put it in a product brochure, it is not done. "Nothing
  overflows" is not "ready": write a short critique per round — shared
  edges, baselines, one accent, no boxes for their own sake — and measure
  (where a box ends against the window) when the eye is not enough.
- **An assistant button has one place.** When the app has an assistant (a
  voice or chat button), it sits on the **same spot of the viewport on every
  screen** — the house, a room, Now playing, a camera, any full-screen view —
  within a few pixels and at the same size. People reach for it without
  looking, so a button that moves with a bar's width, or changes corners from
  one screen to the next, is a button they miss. Bars end before its column
  instead of carrying it as a cell; a full-screen layer keeps it floating on
  that spot rather than hiding it or moving it into its own bar; a dialog
  over the page may hide it, never move it. Measure it: its centre on each
  screen against the home screen's, not by eye. Only the app's owner asking
  for a different place changes this.
- **A screenshot taken right after load can catch a transition.** Before
  "fixing" a colour seen in one, wait on the computed style and look again
  (a button that looked disabled was 160 ms into a fade).

## 0a. Every press shows — subtly

Every control that fires an action shows it was pressed: a brief, quiet
give — a gentle scale (0.97–0.98) and a touch of shade (`brightness` ~0.9),
**100–180 ms ease-out**, released as the finger or the key lets go. Never a
bounce, never a flash, never a delay before the action. With
`prefers-reduced-motion`, a shade instead of a movement — a cue, not none.

The same for every input: pointer, touch (where `:active` is unreliable) and
the TV remote (where `:active` does not exist — OK is keydown Enter, keyCode
13, on the focused control). So the pressed state is a class driven by
events: the templates' `src/press.ts` (`createPressFeedback()` in `App` and in `Panel`,
so the demo and the tests that mount `Panel` alone have it too; it installs once)
sets `.is-pressed` on pointerdown and on OK and clears it on release, cancel
or blur; the stylesheet draws it. Chrome 68 safe: transitions, transforms
and `filter` are fine (no `inset`, no flexbox `gap`, no `:focus-visible`). On
a TV the pressed rule must come after the focus scale, same specificity, so it
wins while held.

`/bli-app:verify` holds every control it presses (never releasing on it, so it
fires nothing) and fails one whose look does not change; `tv-verify` does the
same with OK held on Chrome 68. **The only exception is the developer's
written request**: an entry in the README's `## App rules on top of the
design defaults`, the control's label in **bold** exactly as shown (a
prefix or near miss exempts nothing), `` `press-feedback` ``,
what instead, and their words quoted with who and the date — as for the
hints (`bli-app:publishing` §6). Never add one on your own judgement.

## 0b. Signing out is always there

Every app has a way to sign out unless its author asked for none: a small
mark at the edge (the end of the app bar on a panel, the corner of the safe
margin on a TV), named "Sign out" for screen readers, and a question before
it acts. Signing out also forgets a remembered sign-in ("Keep me signed in"),
for every app on the gateway. The templates have it: `Panel` takes `onSignOut`. To leave it out, the
author's written word is needed, like every exception: an entry under "App
rules on top of the design defaults", `- **the app** · \`sign-out\` · none: <why>`
with their words quoted, who and the date — then stop passing it. The
verifiers read that entry; `--no-sign-out` without it is refused.

**Signing out by another means** — a gesture, such as holding OK for three
seconds — is the author's call, written down: an entry under "App rules on
top of the design defaults",
`- **the app** · \`sign-out\` · <how>` with their words quoted, who and the
date. Only then does the verifier stop asking for a sign-out control. Say how
in the app's help, too. A gesture on number keys does not work on LG's newer
remotes, which have none.

**A kiosk** — an app with nothing to press, a picture of the house — is
declared the same way: `- **the app** · \`kiosk\` · <what it shows>`, quoted.
Its main screen then needs no control (and so no What's new control); it
still needs a way to sign out, or the author's written `sign-out` entry
saying it has none.

## 0b'. "What's new" is always there too

Every template carries it (`src/panel/WhatsNew.tsx`, `src/tv/WhatsNew.tsx`,
both on `createWhatsNew` in `src/whatsNew.ts`): a quiet control that opens the
changelog, and the same view opening by itself once after an update. Restyle
it to the app's design, keep the rule — never on a first install, once per
update, the changelog's text drawn as text, focus back on the control that
opened it when it closes, the version remembered as it opens (leaving
without closing it does not bring it back). A device that remembers no
version shows nothing, however many entries the changelog has: a fresh
install and an update from a version without What's new look the same, so
it never guesses. That update does not open What's new by itself; its
control is always there. On a TV, "Got it" holds focus and is
`data-nav-back`.

## 0c. The installer's hints decide how a resource is presented

Every resource follows its published `hints` (`bli-app:publishing` §6):

- **Confirm** → the control asks first: a sheet (TV: a dialog whose Cancel
  holds focus and is `data-nav-back`) naming what will run — "Run Exterior?"
  — with Cancel and the action. **Do not label it** ("Asks first", a badge,
  an icon): the question itself says so the moment it is pressed, and a
  caption on every such control is noise that only announces a dialog (the
  product owner, 2026-12-02: "the ASK FIRST label should disappear, i will
  realize that there is a confirmation needed once i press it"). The same
  holds for any label whose only job is to describe what pressing will do
  next — let the next step show itself. A question nobody published is
  still wrong: ask exactly when `confirm` says so.
- **Compact** → the compact presentation (a chip, a half-height tile).
- **On scenes / camera / dimmer / shade / thermostat view** → where it is
  offered: a gate marked "On camera view" sits beside the camera.

Never on your own judgement — not because a name sounds dangerous, not
because the resource stands in for another. The only exceptions are the
user's written ones, in the README's "App rules on top of the published
hints"; `/bli-app:verify` fails a confirm that differs without one.

## 0d. Visual first: the eye answers before the network does

Between a press and the product changing there is an interval. An app that
skips it either lies (draws the target as done) or looks dead (nothing for a
second, then a jump). Draw the interval:

```
idle → pressed → in flight → confirmed
                           → rejected    (e ERR, or e OK c … 0)
                           → unchanged   (acknowledged; the state never came)
```

- **Pressed within a frame** — §0a.
- **In flight at once, on the control itself.** Where the user asked to go is
  drawn immediately in an intent style: a quiet ring of the accent breathing
  slowly, a link ring closing, the chosen queue row starting its heartbeat.
  `data-intent` and `aria-busy="true"` on the control while it lasts.
- **Done only when confirmed.** The target is drawn as done when the product
  reports it, not at the acknowledgement: `e OK` says the command was taken,
  not that anything changed. The one exception is direct manipulation under a
  finger (a fader, a slider), where the overlay is the point (§3). **Never
  "now playing"**: a queue marker that moved on the optimistic index showed
  a success nobody saw — the product never moved there.
- **What answers a press is checked in view, not in the DOM.** A placeholder
  appended to the end of a list that scrolls, below its visible height,
  answered nothing anybody saw: bring it into view (`scrollIntoView({ block:
  'nearest' })`), and keep its line short enough for the row.
- **No spinners, no success toasts.** The settling is the confirmation.
- **Reduced motion gets a still equivalent**: the ring stays, it does not
  breathe. So does the low tier (§10).
- **The ring is drawn once; only a `::after`'s opacity breathes.** Animating
  the `box-shadow` repaints the control on every frame for as long as the
  command is in flight; on the templates' ring, 12 tiles in flight, that was
  30–41 ms of paint every 3 s on Chrome 68 and none with the `::after`
  (`references/performance.md`).
- **Replaced is not failed.** A newer command on the same resource whose
  intent overlaps cancels the older one, whole (last write wins): its
  `settled.outcome` is `cancelled`. Draw that as *replaced* — the control
  simply follows the newer intent — and log nothing: it did not fail.
- **Rejected or unchanged: back to the confirmed state, and one log line.**
  The control showing what the product reports IS the feedback: no visible
  failure label, no toast or status line, no "Did not run" / "Did not move" /
  "did not change" text, no error chip on the tile (the owner, 2026-12-02:
  "move that message to the log, making it not visual to the user, and in the
  log also reporting what condition was unmet"). Each failed item of the
  latest run writes ONE `[bli]` line (`console.warn`, on in production): the
  product's name and address, the command, refused (with the gateway's
  reason) or timed out (after how long), and each expected field against the
  last reported value — `[bli] Beovision Premiere (Main/Living/RENDERER/
  Beovision Premiere): PAUSE timed out after 45 s; expected STATE=Pause, last
  reported STATE=Play`. A superseded or cancelled run logs nothing.
- **No app-invented outcome labels at rest either**: no "Last run" caption on
  the scene that ran last. At most a quiet visual mark (a tint), never text,
  and nothing announced for it.

The SDK hands the interval over, so an app never parses a command to draw it
(`bli-app:sdk` → `references/primitives.md`):

- `createResourceCommand(address).pending[]`: each command in flight, its `phase`
  (`'sent'` | `'acked'`) and its `intent` — what it asked for, e.g.
  `{ PLAYQUEUE_INDEX: 3 }` for `SET_INDEX`, `{ MULTIROOM_ORIGIN: <id> }` for
  `LINK`.
- `settled`: how the last command sent **through that primitive** ended —
  `confirmed`, `rejected`, `timedout` (acknowledged, unchanged),
  `superseded`, `cancelled` — with its intent. Give each control its own
  `createResourceCommand`: a fader's outcome never shows on a button beside it.
- `createPlayqueue` gives `intendedIndex` beside `playingIndex`.

Each of these is a tracked getter: read `command.pending` where it is
drawn (in JSX, or a function JSX calls), never copied into a local or
destructured off the primitive — a copy is frozen at the moment it was
taken.

In flight is `phase === 'sent'`, **or** a non-empty intent that has not
arrived yet. A command with no intent (a scene's `FIRE`) is done at the
acknowledgement; do not let it breathe until the overlay window ends.

`/bli-app:verify` presses every control on the main screen that sends a
command with the gateway's answer and the state held, and fails one that
does not carry `data-intent` and `aria-busy="true"` itself (not on a
wrapper) from the press until it is confirmed — held for 2 s, so a timer
does not pass — or keeps them after. **The only exception is the developer's
written request**, as for press feedback (§0a): an `` `intent` `` entry under
the README's `## App rules on top of the design defaults`, the control's
label in **bold** exactly as shown, their words quoted with who and the
date.

```tsx
const command = createResourceCommand(() => props.address);
// Called where it is drawn, so only these two attributes follow `pending`.
const inFlight = (name: string) => command.pending.some(
  (p) => p.command === name && (p.phase === 'sent' || Object.keys(p.intent).length > 0));

<button type="button" data-intent={inFlight('STANDBY') ? '' : undefined}
        aria-busy={inFlight('STANDBY') || undefined}
        onClick={() => void command.send('STANDBY').catch(() => undefined)}>Standby</button>
```

```css
/* The ring is drawn once, on a ::after; only its opacity animates, which
 * the compositor draws alone (animating the box-shadow itself repaints
 * every tile in flight on every frame). Chrome 68-safe: no `inset`
 * property, four offsets. Inside the control: the outer ring is the
 * focus ring's, and a control in flight must not look focused. */
[data-intent] { position: relative; }
[data-intent]::after {
  content: ''; position: absolute; top: 0; right: 0; bottom: 0; left: 0;
  border-radius: inherit; pointer-events: none;
  box-shadow: inset 0 0 0 2px var(--accent);
  opacity: 0.4; animation: intent 1.8s ease-in-out infinite;
}
@keyframes intent { 0%, 100% { opacity: 0.4; } 50% { opacity: 1; } }
:focus { box-shadow: 0 0 0 var(--ring) var(--accent); }   /* focus alone */
@media (prefers-reduced-motion: reduce) {
  [data-intent]::after { animation: none; opacity: 1; }
}
[data-motion="reduced"] [data-intent]::after { animation: none; opacity: 1; }
```

On a TV the control that fired is usually the focused one, and the focus
ring — the outer accent ring — is the remote's cursor: it belongs to
`:focus` alone. A tile in flight never draws it (unfocused, it would look
focused); its cue is inside, one the ring does not draw — the TV template
uses an inner glow on a `::after` (`box-shadow: inset …`, which Chrome 68
has; it is the `inset` *property* it lacks), and at the low tier and under
reduced motion a still badge in the corner, clear of the name.

The templates do it: the panel's command buttons and the TV's scene tiles.
The play-queue chapter (`bli-app:resources` →
`references/play-queue.md`) builds a queue row the same way.

## 0e. Content and multiroom screens: say exactly what happened

What follows is built on top of §0a (press feedback) and §0d (in flight, then
done only when confirmed), and changes neither. The data comes from the SDK's
primitives and plans, never from wire logic of the app's own
(`bli-app:rules` §5).

- **Each page status is drawn as itself.** `createContentBrowse` gives `status`:

  | status | what the screen says |
  |---|---|
  | `ok` | the items |
  | `empty` | "Nothing found" — the provider answered and had nothing |
  | `unsupported` | "Not available on this product" — never "Nothing found" |
  | `failed` | "Could not load", with a retry; `failure.kind` (timeout, disconnected, refused…) can say more |
  | `needsReauth` | "Sign in again", and where: the account link is on the gateway, not in the app |

- **"More" only when `hasMore`.** A radio search cannot page: it gets no
  "more", and no control that loads the same page again.
- **An add has its outcome.** It is pending (§0d) until the outcome of
  `playAndConfirm` / `createPlayqueue().add` arrives:
  - `queued` → done;
  - `nothingQueued` → back to rest, and the log line (§0d): nothing on screen;
  - `unverifiable` → neutral: back to rest, claiming nothing.

  Never a "done" on the acknowledgement.
- **"Add to queue" only where it can queue.** Offer it where
  `createContentPlayer().canQueueProvider(provider)` is true. Radio has none:
  "Play" tunes it.
- **Only compatible multiroom targets.** List a product as a join or
  bring-in target only when its `createMultiroom()` plan is `available`. A
  target worth showing but unavailable is disabled, with the plan's
  `reason` beside it (§5). A product publishing another multiroom type
  family is not a target at all.
- **"Leave" only where there is one.** `leavePlan` decides it. A leader is
  never offered Standby as "leave": on a leader it would switch the product
  off.

## 1. Three CSS facts that will bite, and did

**Every line of a tile must be its own block.** `overflow: hidden` and
`text-overflow: ellipsis` **do nothing on an inline box**. Left as `<span>`s, a
tile's name, zone and status run together into one unbroken line —
`Essence rndunassigned resourcesSTOPPED` — and then keep going straight out of
the column.

```css
.tile__text { display: flex; flex-direction: column; min-width: 0; }
.tile__name, .tile__zone, .tile__status {
  display: block; min-width: 0; max-width: 100%;
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
```

**Never a bare `1fr` in a grid template.** `1fr` is `minmax(auto, 1fr)`, whose
floor is min-content — so one long unbroken product name in a flexible column
widens the whole grid and the *page* scrolls sideways, clipping the first
column's heading.

```css
grid-template-columns: 260px 20px minmax(0, 1fr) 20px 320px;
```

**A centred grid item is as wide as its longest line.** With
`justify-items: center` (or `justify-self: center`) an item is sized to fit
its content, and a `nowrap` line's content is the whole line: a long
"artist — album" ran past both edges of the window beside a side panel, and
its ellipsis never applied because its box never got narrower than its text.
Cap it; a short line keeps its own width:

```css
.stage--centred .info { min-width: 0; max-width: 100%; }
```

Both of these pass every DOM test, because **jsdom applies no stylesheet unless
you hand it one**. Test them by injecting the real CSS and reading
`getComputedStyle` — see `bli-app:testing`.

---

## 2. One code path for touch and mouse

Pointer events, captured. Not `mousedown` + `touchstart` + two window
listeners.

```tsx
onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); … }}
onPointerMove={…} onPointerUp={…} onPointerCancel={…}
```

`setPointerCapture` means a drag that leaves the element keeps tracking, which a
`mousemove`-on-window listener only approximates. And there is one code path to
get right instead of two that drift.

### Gestures: record the baseline at the start

A control that moves *other* things needs to know where they all started, and
must be told **before** the first value arrives. Reading "where they started"
again half way through a drag reads values the same drag has already moved:
with an optimistic overlay that double-counts; without one the followers stop
following altogether.

### A drag is not a tap

If the whole tile is both a swipe target and a button, the click that ends the
drag must be swallowed:

```tsx
let moved = false;   // a plain variable: the component body runs once
// pointermove: if (Math.abs(dx) > 3) moved = true;
onClick={() => { if (consumeClick()) return; props.onToggle(); }}
```

Five pixels to the unit is a comfortable swipe rate. A 24px slider track is a
poor target for a thumb; **the whole card is a good one** — offer both.

---

## 3. Provenance: draw it, do not write it

Four statuses — `unknown | confirmed | optimistic | stale`.

- **No tile ever wears the word "UNKNOWN".** An unsettled value gets a slow
  heartbeat; a stale one dims.
- **A commanded value that the device has not confirmed says so** — the slider
  fill breathes. A slider is the control people watch to decide whether the
  panel is listening.
- **The em dash `—` is reserved for a reading you do not have.** A fact you
  *do* hold is a sentence: an empty zone says "No resources", never `—`.
- **Only chips you can act on survive as chips**: offline, flat battery.
- **A momentary control has no state to be unknown about.** Do not stamp one
  on a scene.

---

## 4. Never a wire name on a face

`_TURBO` is "Turbo". `SET_DURATION` is "Set duration". A source is called by
its published `name`, never by `SELECTED_SOURCE` (which is a HIP address) or by
its input address.

The wire name is what goes **on the wire**, unchanged. Presentation must never
leak into the protocol — and a card with a humanised label deserves a test
asserting *both halves*: the humanised text is what you click, the raw name is
what is sent.

The detail sheet is the technical view. That is where a raw name belongs, and
where an undeclared reported field is shown as-is.

---

## 5. A control with no declared command is disabled

If the product declares no `PLAY`, the play button is **off** — not hopeful.
Sending a command that matches nothing returns `e OK c <msg> 0`, which is a
failure that looks like success.

Equally: **a declared command is not automatically a control.** Publishing a
command says the gateway will accept it, not that a resident should be offered
it. `COLLAPSE` and `CANCEL` on a macro are execution-engine semantics — real,
and meaningless while you are standing in the room. Withhold them from the
face, keep them in the detail sheet, and **never suppress the only way to do
something** (check what remains before withholding — dropping `MUTE`/`UNMUTE`
as "duplicates" leaves products with no `SET_MUTE` unable to mute at all).

The same holds for a plan: when `joinPlan` / `expandPlan` / `leavePlan` is
`available: false`, the control is disabled, or left out, and its `reason`
is what the screen says. That is the only honest answer to "why can't I?".

---

## 6. Icons are masks, not images

```css
.icon {
  display: inline-block; width: var(--icon-md); height: var(--icon-md);
  background-color: currentcolor;
  mask-image: var(--icon); mask-repeat: no-repeat;
  mask-position: center; mask-size: contain;
}
.icon:not([style*='--icon']) { background-color: transparent; }
```

An icon then inherits `currentColor` and follows whatever colour the thing
around it is in — no `--icon-filter` per theme, and no second filter for icons
sitting on the accent colour. The `:not()` guard makes a missing icon paint
**nothing** rather than a solid block, which otherwise reads as "broken icon"
and sends you hunting through CSS.

Never inline an `<svg>`: the per-app CSP carries no `unsafe-inline`. A `data:`
URI mask is fine — `img-src` allows `data:`.

---

## 7. Feedback that respects the reader

- **Failures are logged, not shown.** A command that did not reach its target
  is one `[bli]` log line naming the unmet condition (§0d); the control, back on
  what the product reports, is all the screen says. What stays visible is what
  a person must act on: a sign-in or session error, the lost link to the
  gateway, a page of content that could not load (with its Retry), and the
  assistant's own replies in its chat. A success or an informational note goes
  by itself.
- **A tile that silently does nothing is indistinguishable from a broken one.**
  If a tap cannot do anything, let it through and answer with a reason.
- **Never claim success you did not verify** — not as a label, and not by
  leaving the control on the asked value: it shows what the product reports,
  and the failure is in the log. A loop that fires standby at ten
  products and then says "all products turned off" is lying if nine failed.
- **Ask before something somebody in another room notices.** "Everything off"
  is that action.
- **Modals leave the way they arrived**, driven by the animation's own
  `animationend` — not a timer set to roughly the CSS duration. A duration in
  two places drifts, and the stylesheet's is the true one. Keep a
  `requestAnimationFrame` fallback: with `prefers-reduced-motion` the animation
  is 0.01ms, and in jsdom no animation event ever arrives.

---

## 8. It is a wall panel

- **Every interactive element is at least 44px in both axes — at every
  window size, the phone's (390×844) above all.** A size in a viewport unit
  that is 46 px on a tablet is 42 px on a phone: one panel's every control
  was, and a 21 px sign-out mark passed a check made at tablet size only.
  Measure at the smallest window too.
- **`user-select: none`** on the body: a long press must not select the label
  under the thumb.
- **Safe-area insets on all four sides** — `env(safe-area-inset-top)` on the
  header, `-bottom` on the last scrolling column, `-left`/`-right` on both.
- **`100dvh`, not `100vh`**, for the shell.
- **A box and what it holds scale by the same thing.** Never a box sized in
  `vw` holding content sized in `vh` (or the reverse): the two agree only at
  one window shape. Viewport-relative sizes go in `vmin`; a box is capped at
  `max-width: 100%` of where it sits, a grid child gets `min-width: 0`, and
  text may wrap. `/bli-app:verify` lays every screen out at 1920×1080, 1280×720,
  1200×1200, 1366×768, 820×1180 and 390×844 and fails anything sticking out
  of the window, or out of a box that paints or clips, or a page that
  scrolls sideways — read its `<screen>-<size>.png` shots, too.
- **Escape closes every dialog**, and the backdrop is a click target. There is
  no Escape key within reach of a wall panel, so the backdrop is the real one.
- **`role`, `aria-pressed`, `aria-label` and keyboard handlers on tiles** — a
  `div` that acts like a button must say so. `role="slider"` with
  `aria-valuemin/max/now` and arrow keys on a custom slider.
- **Every control has a unique accessible name that names its target**:
  `aria-label="Turn on LED Strip"`, not four buttons all called "Turn on";
  `"Kitchen, light"` and `"Kitchen 3/4, button"`, not two that start alike.
  A screen reader needs it, and so does `/bli-app:verify`: it finds a
  control by its label plus an index ("Turn on (1 of 4)") and finds it again
  by that name. When another control's label changes mid-run, the index
  points at a different element, and a check fails on a control that is
  right. Unique, stable names remove that.
- **Full-screen media is contained, never run past the window.** A picture,
  a video or a canvas that fills the screen is sized to the window
  (`object-fit: contain`, or the window's own size), and when it must be
  cropped to fill, it is cropped *inside its own canvas* (drawn cropped in
  WebGL or 2D) while the element stays exactly the window. An element
  larger than the window — even a deliberate full-bleed crop — fails the
  layout check like any control that sticks out. (A box bigger than its
  grid container is also not centred by `place-items: center`: it is pinned
  to the start edge. Centre an oversized one with explicit `left`/`top`.)
- **`@media (prefers-reduced-motion: reduce)`** flattens every animation. A
  tile that breathes forever is the worst offender for anybody with a
  vestibular disorder.

### Layout lessons, measured

Each of these was found on a real panel, most of them more than once:

- **No negative margins to make room for a focus ring** (or to line a word
  up with an edge). Each one stuck out of a box that paints, and
  `/bli-app:verify` failed it — four times on one panel. Give the room
  with padding inside the box, or move the line that paints.
- **A row of cards never scrolls sideways** on a pointer or touch panel: it
  stops mid-card and reads as "falling off the screen". It holds what fits,
  plus a "+N" control that opens the rest (§9). (A TV's tile row is moved
  through with the remote, one tile at a time, and may scroll —
  `bli-app:tv` §4.)
- **Measure with a `ResizeObserver`, not once.** A row measured before a
  neighbour appeared beside it kept the width it no longer had.
- **Do the arithmetic before styling.** A column is what is left after the
  header and the footer, not what looks right at one size; add a card's
  contents up before giving it a width. Give a fixed-shape thing
  `flex: none`, or flexbox squeezes a disc into an oval.
- **No −/+ steppers off a TV.** A finger or a mouse drags the strip; on a TV
  the remote focuses it and OK grabs it (`data-nav-holds`). Steppers only
  where the remote is the only input.
- **One label, one line.** A label that wraps, or is cut off, is the wrong
  label: shorten it and let position say the rest.
- **After resizing anything in a shared line, measure the line.** A control
  made 44 px tall moved its text onto the neighbours' baseline and dropped
  one eyebrow 6 px below the others — measure that the line's bottoms are
  still equal, not just the control.

---

## 9. Say what is missing

Silent truncation reads as "covered everything". If a layout bounds what it
shows — top-N, a collapsed drawer, an overflow sheet — say so on screen and
make the rest reachable in one tap. **Nothing is ever hidden to make room**: if
it does not fit the face it is in the sheet, and if there is no vocabulary for
it in the sheet it is in the generic surface.

## 10. Rendering performance

A TV is a 2020 Chrome 68 on a slow CPU; a wall panel may be older still.
Everything here was measured, and every rule cites its source:
**`references/performance.md`** — read it before drawing motion, a long
list, images or a loading state. The short form:

- **Start the device profile in the entry module**, before `render()`:
  `src/entry.ts`, with no JSX, imports `@khimo/bli-app/polyfills` first, then
  calls `applyDeviceProfile(document.documentElement)`, then `start()` from
  `main.tsx`, which renders (`no-device-profile`). A module that renders as
  it is imported renders before the entry's own lines run.
  Every device starts at the top tier; only measured slow frames step it
  down. The browser's missing features choose fallbacks, never the tier.
- **Offer the Effects setting** (Auto / Full / Reduced) in every app: on
  webOS 5 it is the only reduced-motion switch.
- **Write the tier contract**: `[data-tier="low"]` drops blur, backdrop,
  ambient and infinite animation (an in-flight cue stays, still and
  blur-free: the TV template's corner badge) and keeps transitions their
  length (shortened, they measured costlier);
  `[data-motion="reduced"]` keeps opacity fades only and the still cue; press feedback and the
  focus ring stay at every tier (`missing-tier-css`).
- **Animate `transform` and `opacity` only** — rings and glows on a
  `::after`'s opacity; never transition `box-shadow`, a size, a position
  or a colour (`animated-paint-property`). A colour changes at once, or
  cross-fades where a smooth change matters: the new colour on a
  `::before` under the label, its opacity transitioned — the recipe is
  `references/performance.md` §6, "A smooth colour change"; without its
  `isolation` and `z-index` the colour covers the label. No `will-change` at rest
  (`persistent-will-change`).
- **A skeleton for every loading state**, BliApp's `fallback` first: the
  SDK mounts the panel only once the first document is in (bounded by
  `INDEX_WAIT_MS`), holding the fallback from the session check until then,
  mounted once. A `<Loading>` boundary gets a `fallback` sized as what will
  be there. Never `null`, never a lone spinner (`blank-loading-state`).
- **Pause timers while the page is hidden** (`timer-while-hidden`).
- **Size every image** (`unsized-image`), `decoding="async"`, art at the
  size shown, lazy through `IntersectionObserver`.
- **Virtualize lists that can pass about 100 rows** with `createVirtualizer`
  from `@khimo/bli-app/virtual`, over `@tanstack/virtual-core` (an app
  dependency; `@tanstack/solid-virtual` is Solid 1 only)
  (`unvirtualized-long-list`). The focused row is rendered last, never
  sorted in: set the focused index, `flush()`, `scrollToIndex`, then
  `focus({ preventScroll: true })`. Keep the DOM under Lighthouse's 800
  nodes (`dom-size`, reported by `/bli-app:verify`).
- **`build.target: 'chrome68'`** in `vite.config.ts`
  (`missing-build-target`), and check the Chrome 68 traps table before
  using any CSS or API newer than 2018.
- **`delivery`**: keep the default `'frame'`; `'leading'` when the app is
  about reacting to one change at a time.

## 11. The owner's rules, for every Solid app

Each is checked by the plugin's verifiers or audit where a machine can
check it; where it cannot, the reviewer asks. Every exception is the
author's **written** request in the app's README, as §0a and §0c say:
never on your own judgement.

- **Sign-out in every app** (§0b): `Panel` takes `onSignOut` and draws
  `SignOutButton`; on a TV, the corner of the safe margin.
- **Installable** as an app of its own: the bundle's manifest, the four
  icons from `icon.svg` (`npm run icons`), and `/bli-app:verify` asks
  Chromium whether it would install it. A kiosk that must not be installable
  is a written `installable` entry.
- **Elegant press feedback on every action control** (§0a):
  `createPressFeedback()` from the template's `src/press.ts`, called in
  `App` and in `Panel`; pointer, touch and the remote's OK alike.
- **The published hints are followed** (§0c): Confirm, Compact, On camera
  view (`cam`), On scenes / dimmer / shade / thermostat view, read through
  `src/hints.ts`, unless the author overrides one under "App rules on top of
  the published hints".
- **Responsive at every viewport** (§8): every screen at 1920×1080,
  1280×720, 1200×1200, 1366×768, 820×1180 and 390×844, nothing sticking out
  and no page scrolling sideways; masonry or bento layouts checked at the
  smallest one too.
- **Chrome 68 is the floor for a TV** (LG webOS 5): `build.target:
  'chrome68'`, the SDK's polyfills first in `src/entry.ts`, no CSS or API
  newer than 2018 without the fallback `references/performance.md` lists.
- **Visual first, optimistic intent** (§0d): the press shows within a
  frame, the intent is drawn at once on the control (`data-intent`,
  `aria-busy`), and the target is drawn as done only when the product
  confirms it.
- **Optimistic performance tiers**: every device starts at the top tier;
  only measured slow frames step it down, never a guess from the user agent
  or a missing feature (`references/performance.md`).
- **No left-border accent cards** (§0): not recommended, and not enforced.
- **Solid 2.0 idiom only**: no React shapes, names or aliases — no
  `className`, no camelCase attributes, no `use*` but a context lookup,
  `<For>`/`<Show>`/`<Loading>`/`<Errored>` instead of `.map` and early
  returns, props and primitives read where they are drawn, never
  destructured.
- **Measured wins only**: a performance change ships when a measurement
  shows it helps (`/bli-app:verify`'s performance step, at
  `data-tier` high and low); an unproven one does not.

### 11a. A house or room summary offers what is published, never an invented action

The house bar shows the house's **global scenes as published**, plus
genuinely global published resources, plus a cameras entry. It never shows
a group action the app made up: "Close all shades", "All music off", "All
lights off". Such a button is a scene the installer never made: it runs on
the app's guess of what "all" means, and nobody can change it from the
gateway. If the house needs one, the installer publishes it as a global
scene, and it then appears by the rule.

- The global zone is the one published with `special: true`
  (`index.globalZone()`, or `zone.special`); never found by its name, which
  the installer can rename. Its MACROs and BUTTONs not `hide` and on the
  scenes view are the house's scenes, in published order, each drawn with
  the room's scene control (its own Confirm, press feedback and in-flight
  mark).
- Another resource published in the global zone (the house's alarm) may sit
  in the bar; one published in a room belongs to that room. Navigation that
  sends nothing (the cameras) and a read-only summary line are not actions.
- A house whose global zone has no visible scene shows none: no
  placeholder, no stand-in picked from a room.
- The audit asks about it: `invented-group-action` (`GRAMMAR`), a label
  naming an action over a group. Inside a device-group card the All row is
  the rule's own (§11c) and stands.

Worked recipe: `references/recipes/house-global-scenes.md`.

### 11b. A camera view carries its room's "On camera view" resources

Over each camera, a bubble for **every resource the publishing document
marks On camera view** (hint `cam`) in that camera's room: the gate over its
camera. Each bubble is operable in place, with its own control and its own
hints: Confirm asks first, press feedback and the in-flight mark as
anywhere else. The Solid TV template's `CameraView` draws them in
`.viewer__bubbles`.

Each type gets its own small control there: a scene button for a MACRO or
a BUTTON, a light for a DIMMER (or a GPIO on the dimmer view), a shade for a
SHADE (or a GPIO on the shade view), a switch for any other GPIO
(`references/recipes/camera-view-bubbles.md`).

FIXME: a type marked `cam` with no small control in the template (a
thermostat, an alarm) draws no bubble yet; it needs one before the rule
holds for every resource.

### 11c. A device-group card: one rule, at most five rows

A card for a kind of device in a room (lights, shades, and the same opener
for scenes, speakers, cameras and climate) shows its rows by one pure
function, `deviceGroupRows` in the template's `src/deviceGroups.ts`, used by
both the card and its sheet's sections, so the two never disagree. Use it;
do not write another.

- **At most five rows, All included.**
  - 1 device: just it, no All.
  - 2–4 devices: All, then each.
  - 5 or more: All, up to three groups, then Others — four groups when
    they cover every device (no Others then).
  - No groups found: All, the three most used, then Others.
  - What is left beside the groups is shown device by device when it fits
    in the five, so an Others of one device shows that device's name.
- **The rows after All are a partition**: every device is in exactly one.
  **One dimension per card**: groups by the **first word** of the names
  first; by the **last word** only if no first word makes a group of two or
  more; the **most used** only if neither does. The largest groups win, the
  rest fold into Others; rows are shown in the published order of their
  first member, never largest first (size decides only which groups are
  kept), Others last. Each row has a kind and a key of its own.
- **Words are compared, never understood.** A word is a run of letters and
  digits; two names share one when it is identical ignoring case and
  accents ("Salón", "salon"); the group is labelled by the word as first
  written, first letter capitalised. No stop words, no language
  knowledge. Only structure filters: a group needs two or more members, a
  word every device shares is All and is dropped as a group, and a word
  with no letter (digits, punctuation) never forms one — "Spot 1" and
  "Spot 2" group under Spot, never under 1.
- **Most used is this device's own count**, never published:
  `createUsage(appId)` counts presses in `localStorage`, namespaced by the
  app's id (in memory for the page when the storage refuses). The rows are chosen when the room opens and stay while it is
  open (nothing reshuffles under the focus); the chosen ones are shown in
  published order; with no history, the installer's order.
- A published priority hint, were one ever published, would outrank names
  and counts. None is known today.
- **One opener.** The card's header (icon, title, status line) opens the
  whole list in the app's standard sheet, with the dialog motion, the count
  and a `›`. A group row's name opens the sheet at that section. No
  "Each X (n)" chip.
- Check it in a masonry or bento layout, at the smallest viewport
  (390×844), and on a TV for D-pad travel through the rows.

Worked recipe: `references/recipes/device-groups.md`.
