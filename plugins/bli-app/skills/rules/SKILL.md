---
name: rules
description: Building a BeoLiving Intelligence Custom App (a .blapp) on @khimo/bli-app over HIP-on-WebSocket. Use when creating, porting, reviewing or debugging any BLI panel or app — including anything that reads /blgwpservices.json, opens /ws/hip, drives resources, or is packaged as a .blapp. Covers the one rule that is not negotiable (HIP and the publishing document only), the per-app Content-Security-Policy, the five layers, the protocol facts worth not rediscovering, and the workflow.
---

# Building a BeoLiving Intelligence Custom App

A custom app is a static single-page app installed on the gateway, served from
`/apps/<id>/`, that drives the house over **one WebSocket** carrying the Home
Integration Protocol. `@khimo/bli-app` is the SDK; the app is Solid 2.0
and CSS on top of it.

Load the sibling skills as the work needs them:

| skill | when |
|---|---|
| `bli-app:sdk` | which primitive or façade to reach for, and how a Solid component reads it |
| `bli-app:publishing` | what `/blgwpservices.json` carries, and how to get something out of it |
| `bli-app:resources` | what a resource type IS to a panel — standard vs extension, cameras, what to draw |
| `bli-app:renderers` | anything touching RENDERER / AV renderer, multiroom, volume, sources |
| `bli-app:ui` | drawing a tile, a control, a layout, a gesture |
| `bli-app:testing` | writing tests, or a test is lying to you |
| `bli-app:running` | starting it — against a real gateway, or against a mocked house |
| `bli-app:tv` | a panel for a TV: the remote, Back, Chrome 68, ten-foot layout |
| `bli-app:react-to-solid` | porting a React custom app onto Solid: the name map, the shape rule, the traps |

## Using this plugin from Claude Code or Codex


**The plugin root** is the directory two levels above this `SKILL.md` — the
one holding `scripts/`, `skills/`, `templates/` and `vendor/`.

Every workflow is a skill of this plugin, the same in both agents:
`skills/<name>/SKILL.md`, with the user's request as `$ARGUMENTS`.

- **Claude Code** runs one only when called, `/bli-app:new`, `/bli-app:dev`,
  …, and sets `${CLAUDE_PLUGIN_ROOT}` to the plugin root.
- **Codex** calls one with `$bli-app:new` (or from `/skills`) and sets no
  variable: wherever a skill says `${CLAUDE_PLUGIN_ROOT}`, substitute the
  plugin root's absolute path yourself. A step that says to run something with
  `!` is Claude Code's: in Codex, ask the user to run that command in a
  terminal. The reviewers in `<plugin root>/agents/*.md` are Claude Code
  subagents; in Codex, read the file and do that review yourself.

| workflow | file | for |
|---|---|---|
| bli-app:new | `skills/new/SKILL.md` | scaffold a panel, SDK vendored in; `--tv` for a TV panel |
| bli-app:update | `skills/update/SKILL.md` | bring a panel's SDK up to the plugin's |
| bli-app:dev | `skills/dev/SKILL.md` | run it, live or mocked |
| bli-app:check | `skills/check/SKILL.md` | the release gate |
| bli-app:audit | `skills/audit/SKILL.md` | the hard-rule and CSP scan |
| bli-app:port | `skills/port/SKILL.md` | port a panel off the model API |
| bli-app:parity | `skills/parity/SKILL.md` | compare a port with its original |
| bli-app:from-react | `skills/from-react/SKILL.md` | write the Solid edition of a React custom app beside it |
| bli-app:verify | `skills/verify/SKILL.md` | the built app in a browser, every viewport and requirement |
| bli-app:check-installed | `skills/check-installed/SKILL.md` | what a gateway publishes about the installed app |
| bli-app:eject | `skills/eject/SKILL.md` | copy a kit component into the panel, to change it there |

---

## 0. THE HARD RULE

**Every piece of information the app uses comes from exactly two sources:**

1. **HIP**, over `/ws/hip` — commands (`c`), state (`s`/`r`), events (`v`),
   state filters (`f`), state queries (`q`), data queries (`i`/`n`).
2. **`/blgwpservices.json`** — the publishing document.

**The model API is off limits. There are no exceptions and no "just this
once".**

| FORBIDDEN | USE INSTEAD |
|---|---|
| `/a/model/resourceSpecs` | publishing `specs`, or built-in SRT knowledge |
| `/a/model/commandSpecs` | publishing `specs`, or built-in SRT knowledge |
| `/a/model/resources/<id>/inputConnections` | publishing `resource.sources`, or `LIST_INPUTS` |
| `/a/model/resources/<id>/applications` | the `LIST_APPLICATIONS` data query |
| `/a/model/resources/<id>/customCommands` | publishing `resource.customCommands`, or `LIST_CUSTOM_COMMANDS` |
| `/a/model/resources/<id>/multiroomLinks` | published resources + live `MULTIROOM_ORIGIN` |
| `/a/model/zones` | publishing `areas[].zones[]` |
| any `model://` URL | translate to a HIP data query, or decline |

### Why it is absolute

This is not a style preference. It is the **per-app Content-Security-Policy**,
built by the gateway for every request. An installed app may reach its own
directory and the list below and **nothing else** — the browser blocks the rest
before it leaves the page. A rule broken here is not ugly code, it is a panel
that works in `npm run dev` and is dead the moment it is installed.

Beyond the CSP: the model API is a different contract with a different
lifecycle. Depending on it makes every panel break when that contract moves,
and defeats the reason the SDK exists — one live bidirectional session carrying
everything, instead of a REST surface polled from the side.

### The complete allowlist

```
GET/HEAD /blgwpservices.json     the project tree, and signing in
GET      /productDetails.js      a SCRIPT assigning window.productDetails
         /a/edit/user            requesting an account of this panel's own
         /a/edit/serviceAgreement  reading and accepting the terms
         /a/logout               signing out
         /a/webview/...          MJPEG and snapshot cameras
         /hls/...                HLS camera streams
         /blob/...               images and media
         /ws/hip                 the session
         /apps/<own id>/...      the app's own files — the custom app
                                 manifest and icons included (manifest-src)
```

Three allowances that are easy to miss:

- **`data:` is allowed for `img-src`** — an inlined icon works, including a CSS
  `mask` built from a `data:` URI.
- **External `http:` and `https:` images** are allowed from the gateway
  release that widens `img-src`, so provider cover art shows. Older gateways
  block them: always give an `<img>` an `onError` fallback, and the same app
  is right on both. Images only — never `fetch()` a foreign host.
- **`blob:` is allowed for `media-src` and `worker-src`** — both exist for
  `hls.js`, which assigns a `blob:` URL to the `<video>` and builds its demuxer
  worker from an inline blob. Without `worker-src` it silently demuxes on the
  main thread and merely stutters.
- **The account endpoints are named one by one, never as an `/a/edit/`
  prefix.** That prefix also carries `/a/edit/credentials` and
  `/a/edit/remoteAccess`; granting it would hand an app the device credentials
  to reach the two endpoints it needs.

**`/blob/`, never `/a/blob/`.** The publishing document's specification
documents blob images as `a/blob/$file` and that route does serve them — but it is not in the CSP, so
every image resolved through it is blocked in exactly the deployment the SDK
exists for. `/blob/` is a lighttpd alias onto the same storage.

### When you cannot get something

In this order:

1. **Check the publishing document again.** It carries more than it appears to
   — `sources` really is `inputConnections`, `customCommands` is published,
   `productGroups` really is the master/slave table.
2. **Check the resource's declared `queries`** for a HIP data query that
   answers it.
3. **Check whether it can be derived** from published data plus live state.
4. **Degrade honestly.** Return `undefined`, render nothing or free text, say
   so in the app's own notes — and report it to the gateway's maintainers
   (BeoLiving Intelligence support) so the gateway publishes it. Reaching around to the model API hides the gap instead of
   closing it, and the gap never gets fixed.

When real data does not match the spec (a record with fields missing),
**capture one raw record before building on it** — the dev HIP log shows it
(`bli-app:running`, "Wire evidence"). Styling around a format nobody
has seen ("Untitled", then another label, then an empty cover) only moves
the guess. And reading for an answer stays inside the folders the user
allowed: no skill's advice widens them — ask, or degrade as above.

---

## 1. The dev server must be as restrictive as the CSP

The Vite proxy allowlist is **the same list, endpoint for endpoint** — not a
broad `/a` rule. Then something that would be blocked after install fails in
dev instead, while the cause is still obvious.

```ts
const forward = (extra = {}) => ({
  target: TARGET, changeOrigin: true, headers: { Origin: TARGET }, ...extra,
});
```

`changeOrigin` rewrites `Host` to the gateway; `headers.Origin` makes `Origin`
agree with it. That pairing is not cosmetic — **the gateway refuses a WebSocket
upgrade whose `Origin` host differs from `Host`** (WebSocket has no CORS
preflight, so that comparison is its only CSRF defence), and a page on
localhost cannot set either header itself.

Authentication is **not** injected in the proxy. The browser signs in through
the same proxy, so the gateway's session cookie is stored against the dev
server and travels on the upgrade by itself — exactly what happens to an
installed app on the gateway's own origin.

Two build settings exist because of the CSP and are easy to miss:

```ts
base: command === 'build' ? `/apps/${APP_ID}/` : '/',
build: { modulePreload: { polyfill: false } },
```

`base` must match `id` in `blapp.config.json`. The modulepreload polyfill is
injected as an **inline `<script>`**, which the policy blocks outright — the
app installs fine and then renders a blank page.

---

## 2. Never let a 401 reach the browser with cookies enabled

The gateway answers unauthenticated requests with `WWW-Authenticate: Basic`,
and a browser acts on that header itself: it holds the request open behind its
own credential dialog and the promise never settles.

Measured in Chrome against a real gateway: `credentials: 'omit'` returns the
401 in 21ms; `include` never returns, and neither does a request carrying a
*wrong* password.

So every request runs with `credentials: 'omit'` and authenticates with
`X-Basic` (a scheme browsers do not recognise, which is the point), and the one
request that must *receive* the session cookie runs only after the credentials
have been verified with cookies omitted. The cold-start "am I signed in?" check
makes no request at all — it reads the `whoami` cookie. Only when there is no
live session and the device remembers a sign-in ("Keep me signed in") is that
password presented, through the same cookies-omitted `X-Basic` check.

`BliApp` does all of this. Use it unless you have a specific reason not to.

---

## 3. The five layers

```
L4  Solid bindings         primitives only — no components, no CSS
L3  Resource abstractions  typed SRT façades
L2  Topology + state       publishing index · store · optimistic overlays
L1  HIP protocol           codec · messages · correlation
L0  Transport              WebSocket ↔ lines
```

Rules that hold across the stack, and that an app must not undo:

- **The library describes; the app renders.** No widget kinds in the SDK, no
  components, no stylesheet. It exposes types, ranges and permitted values; the
  app chooses the control. The one deliberate exception is the session
  plumbing in `@khimo/bli-app/auth`.
- **Nothing is trapped behind an abstraction.** A resource whose type the SDK
  does not recognise still exposes every declared command and state. A typed
  façade never hides the generic surface.
- **Never guess.** If a command's effect cannot be predicted, track it as
  pending and overlay nothing. A wrong optimistic value is worse than none.
- **Parameter names are carried verbatim.** Casing is per-query and
  inconsistent inside one driver — commands are UPPERCASE, `SEARCH` is
  lowercase, `LIST_PLAYQUEUE_ITEMS` is UPPERCASE again. There is no rule to
  apply, so never normalise.
- **Values are coerced once, in one place.** `"0"`/`"1"` are booleans,
  `hsv(...)` is a colour, enums compare case-insensitively because drivers
  publish `"Play"` not `"play"`. No `(state as any)` anywhere.

---

## 4. Protocol facts worth not rediscovering

- **`e OK c <msg> 0` is a FAILURE.** Zero executions means the pattern matched
  nothing, so nothing happened. A panel that treats it as success shows a
  control that does nothing and reports that it worked.
- **`e OK c <msg> N`, N ≥ 1, means the driver took the command — not that
  the product did it.** A command missing one declared argument is
  answered the same way and does nothing. When one is acknowledged with no
  effect, compare **the exact line sent** with the command's declared
  arguments (`node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs <TYPE>`) before
  looking anywhere else: every declared argument goes out, empty if need be
  (`ADD_ITEM` carries all six; `LINK` carries `MULTIROOM_TYPE`). Read the
  line on the wire (`bli-app:running`, "Wire evidence"), not the call
  you made: a helper can drop an argument. Then check the product's state
  after it.
- **`LEN` never echoes** the originating message; every other code does.
- **Echoes arrive in at least three spellings** — raw space, `%20`, and fully
  percent-encoded including wildcards. Correlate by decoding both sides
  through the same function, never by comparing raw strings.
- **`q` has no block terminator.** Resolve on the `e` and let `r` rows flow
  into the store.
- **Published compound steps are not wire-ready.** They carry raw spaces, so
  parse and re-encode; never concatenate onto a path.
- **Gateway-declared delays inside compound commands are device timing
  requirements**, not synchronisation sleeps. Honour the published value
  verbatim — there is no callback to await instead.
- **A data query that is abandoned must be ABORTED**, not merely ignored. An
  outstanding query keeps absorbing the gateway's id-less fragments, so a
  superseded search breaks its successor rather than itself. Every SDK primitive that runs a query aborts it from its cleanup when the
  question changes or its owner ends; a query of your own does the same
  (`onCleanup`).

---

## 5. Workflow

**Test-driven is not optional.** For every fix and every feature:

1. Write a failing test that captures the expected behaviour.
2. Run it and confirm it fails **for the right reason**.
3. Implement.
4. Confirm it passes.
5. Run the whole suite.

```bash
npm test          # vitest, all projects
npm run typecheck # tsc --build --force, strict
npm run build     # tsc --build
```

**Build before test.** `@khimo/bli-app` imports `@khimo/bli-app-core`
and `@khimo/bli-app-engine` by package name, whose entries are
`dist/index.js`, so on a clean tree the test run cannot resolve them. Do not
"fix" that with a repo-wide alias to the sources:
it would redirect `packaging.test.ts` away from `dist` and disarm the guard
that catches an export map which cannot import itself.

**Test against reality.** Prefer a captured `blgwpservices.json` from a real
gateway to invented data. Several bugs came from the real document differing
from the spec — most memorably that real gateways publish **no `specs` table
at all**, and that NetworkLink products publish no `multiroomId` in their
configuration.

**Visual first.** Every action control is drawn in flight the frame it is
pressed and as done only when the product confirms it — the SDK hands over
each command's `intent` for exactly that. Build it in from the first
control, not as polish: `bli-app:ui` §0d.

**Content and multiroom come from the SDK's primitives and plans, never from hand-built
wire logic.** What a product can do is published: its `multiroomTypes`, its
`contentProviderTypes`, its sources' `providerTypes`, its declared commands.
The SDK reads those and plans the command. An app that names `LINK`,
`EXPAND`, `ADD_ITEM`, `SET_CONTENT_ID` or `BROWSE` itself skips those rules.

| the app needs | use | the rule it applies |
|---|---|---|
| who plays with whom | `createExperiences()` | JID equality; the source id is taken from the experience, never composed; `INPUT=beolink` alone is not following |
| join, bring in, leave | `createMultiroom()` plans, then the matching action | it is available only when both products' published `multiroomTypes` share a type, and it carries that type; otherwise it is unavailable with a `reason`; Standby is a leave only for a follower; a busy `LINK_RESULT` is provisional, and the action resolves `done` or `notDone` |
| browse, search, favourites | `createContentBrowse` | favourites are `{ mode: 'browse' }` with no id; a page is at most 50 items; `status` is ok, empty, unsupported, failed or needsReauth, and `failure.kind` is typed; "more" only when `hasMore` |
| play, queue | `createContentPlayer()`, `createPlayqueue()` | `play` decides tuned (radio) or queued; `canQueueProvider(provider)` is true where the product declares `ADD_ITEM` and publishes the provider; adds are confirmed (queued, nothingQueued, unverifiable); queue edits go to the playback leader |
| an AV Content Server file on a TV | `renderer.playTvContent` | sends only where the product declares it |
| a radio station's metadata | `createRadio` / `radio.metadata(stationId)` | it needs the station id; nothing is sent without one |

Compute plans at render. A driver can change its `multiroomTypes` while the
app is open; `BliApp` re-reads the document on the gateway's new revision,
so a cached plan goes stale. Canonical rules: `bli-app:renderers`, "Who
can link with whom", and `references/content-routing.md`, "Queued or tuned".
`/bli-app:audit` flags a hand-built command; `/bli-app:verify` fails a
link offered across multiroom types.

## 5a. Every app is installable

The owner's rule: every custom app installs on a computer or a phone as an app
of its own, with the full manifest. `bli-app-bundle` writes the web
app manifest and the `index.html` tags and **refuses** a `.blapp` without
the icons (192, 512, maskable 512, apple-touch 180, rendered from `icon.svg`
by `npm run icons`); `/bli-app:verify` fails a build Chromium would not install;
`/bli-app:audit` and the reviewer flag missing icons. No service worker. It
installs only over HTTPS (or `localhost`) in Chrome, Edge and Android — a
gateway at `http://<address>` gets no install offer — say that plainly, and
never promise more. The only exception is the developer's written request
(`installable` under "App rules on top of the design defaults"). Detail and
sources: `bli-app:sdk` → `references/packaging.md`, "Installing".

## 5b. Every release says what changed

Every app carries a `CHANGELOG.md` beside `blapp.config.json`, and the
bundler refuses a version without an entry in it. The app shows the new
entries once after an update ("What's new"), and the full changelog on
demand. Bump the version and write the entry together, for the people who
use the app. Format and detail: `bli-app:sdk` →
`references/packaging.md`, "What changed".

Every bundle also carries the app's changelog, help and icon in
`blapp.json`, all under names carrying their content: `changelog` is the
`CHANGELOG.md` beside the config, shipped as `changelog.<hash>.md` (and
named in `index.html` by `<meta name="bli-changelog">`, beside
`<meta name="bli-help">`, for gateways that publish neither); `help` is
`HELP.md` (beside the config,
for the people who install and use the app, never the developer's
`README.md`), shipped as `help.<hash>.md`, and the bundler refuses to build
without it; `icon` defaults to the 192 px install icon. And because the
gateway caches `/apps/<id>/` for ten years, revalidating only `index.html`,
only `index.html`, `blapp.json` and `CHANGELOG.md` (kept for older
gateways' admin page, which reads it by that name) ship under a fixed name:
the bundler refuses any other file whose name carries no content hash
(import it from `src/`, never `public/`). Detail: `references/packaging.md`, "The icon and
the help" and "The gateway's cache".

## 6. Getting the SDK

A panel is nothing without `@khimo/bli-app`. Work out where it comes
from **before** scaffolding — a template whose imports resolve to nothing is a
worse failure than no template:

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/bootstrap.mjs
```

| it reports | what it means |
|---|---|
| **VENDORED** | the normal case. The plugin carries the SDK; `scripts/vendor-sdk.mjs <panel>` copies it into the panel's `vendor/` |
| **MONOREPO** | you are inside the SDK's source checkout. Put the panel in the workspace's apps directory and use the SDK's **built `dist`** by package name (build first; no source aliases) |
| **NODE TOO OLD** | switch to Node 22.12+ first (Solid's compiler and its Vite tooling need it) |

The packages are on no public registry: they travel inside this plugin, and a
panel commits its own copy. Updating the plugin does not update a panel —
`/bli-app:update` does. Never fetch `@khimo/*` from a registry. See
`bli-app:sdk` → `references/packaging.md`.
### What a Solid app carries

- **The packages.** `@khimo/bli-app` (the SDK), with
  `@khimo/bli-app-engine` and `@khimo/bli-app-core` beside it, all
  three from `vendor/`; `solid-js` and `@solidjs/web` at the exact version
  the SDK peers (Solid 2.0 is pinned, never a range); `@solidjs/compiler` as
  a dev dependency; `@tanstack/virtual-core` only when the app virtualizes a
  list (`@khimo/bli-app/virtual`). Node 22.12 or newer.
- **The build.** `bliSolid()` from `@khimo/bli-app/vite` is the
  only Vite plugin a Solid app needs: it compiles the JSX with Solid's own
  compiler and serves Solid's development build in dev only. There is no
  hot reload: a change reloads the page.
- **The entry module.** `src/entry.ts`, with no JSX, is what `index.html`
  loads. In this order: `import '@khimo/bli-app/polyfills'` (what
  Solid's runtime needs on Chrome 68), then `start` from `./main.jsx` (a
  module that only defines it), then
  `applyDeviceProfile(document.documentElement)` from
  `@khimo/bli-app/core`, then `start(root)`, which calls
  `render()` from `@solidjs/web`. The compiler hoists `@solidjs/web` above a
  `.tsx` module's own imports, so polyfills imported from `main.tsx` would
  run too late; and a module that rendered as it was imported would paint
  before the device profile is on `<html>`.
- **No double mount, no `key`, no re-render.** A Solid component runs once;
  the reads in its JSX re-run. `bli-app:sdk` says how to read.


---

Commands: `/bli-app:new`, `/bli-app:update`, `/bli-app:dev`, `/bli-app:check`, `/bli-app:audit`,
`/bli-app:port`, `/bli-app:parity`.
And `/bli-app:from-react`, which writes the Solid edition of a React app beside it.
