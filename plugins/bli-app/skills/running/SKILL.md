---
name: running
description: Starting a BeoLiving Intelligence Custom App in development — either against a real BeoLiving Intelligence gateway on the network, or against a mocked house with no gateway at all. Use when running, previewing, demoing or debugging a panel locally, when the dev server proxy is not forwarding, when the WebSocket upgrade is refused, when the sign-in dialog will not clear, or when you need to see a panel without credentials.
---

# Running a panel

Two modes, and a panel should support **both from day one**:

| mode | needs | URL | what it proves |
|---|---|---|---|
| **live** | a gateway on the network, and an account | `/` | the whole stack: proxy, upgrade, sign-in, real devices |
| **mocked** | nothing | `/demo.html` | every screen, both product dialects, every state you cannot make a real house enter |

Neither replaces the other. Live is the only proof the CSP allowlist and the
WebSocket handshake are right; mocked is the only way to see the offline tile,
the stale link, the empty house, or a product type nobody in the office owns.

---

## 1. Live — against a real gateway

```bash
BLI_BOX=<address> npm run dev           # -> http://localhost:<port>/
```

`BLI_BOX` is the gateway's address; the Vite config builds the HTTP and
WebSocket targets from it. `BLI_BRIDGE` overrides both for a gateway whose
image predates `/ws/hip` — point it at a running HIP bridge (it does not
ship with this plugin). Nothing is auto-detected; you say which one you want.

### Prove the proxy before blaming the app

Three curls, and they need no credentials. Run them every time a panel "will
not connect":

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:<port>/          # 200, the app
curl -s -D - -o /dev/null http://localhost:<port>/blgwpservices.json       # 401 + Server: lighttpd
curl -s -D - -o /dev/null -H "Connection: Upgrade" -H "Upgrade: websocket" \
     -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
     http://localhost:<port>/ws/hip                                        # 401 + X-Basic
```

Read them like this:

- **`/blgwpservices.json` → 401 with `Server: lighttpd`** — the proxy is
  forwarding and the *gateway* is answering. A 404 or a Vite HTML page means
  the path is not in the proxy allowlist.
- **`/ws/hip` → 401 with `WWW-Authenticate: X-Basic` and
  `Server: BeoLivingIntelligence`** — the upgrade reached the gateway and the
  gateway refused it, which is exactly right before sign-in. `X-Basic` is
  inert in a browser, which is why the page does not hang.
- **A 502 or a hang** — wrong `BLI_BOX`, or the box is not reachable. Check
  with `curl -sS -o /dev/null -w '%{http_code}' http://$BLI_BOX/blgwpservices.json`
  directly; it should be 401 too.

### If the WebSocket upgrade is refused *after* signing in

The gateway compares `Origin` against `Host` on the upgrade — WebSocket has no
CORS preflight, so that comparison is its only CSRF defence. The proxy must set
both, and a page on localhost cannot set either itself:

```ts
{ target: TARGET, changeOrigin: true, headers: { Origin: TARGET } }
```

Missing `headers.Origin` is the usual cause: everything else works and only the
socket is refused.

### Signing in

The browser signs in through the same proxy, so the session cookie is stored
against the dev server and travels on the upgrade by itself — exactly what
happens to an installed app on the gateway's own origin. Do **not** inject
credentials in the proxy; that hides the one thing dev is meant to prove.

`BliApp` runs the whole flow. If the sign-in dialog never appears and the page
sits on "Checking your session…", the cold-start check is waiting on a request
that was buffered behind a 401 — see the 401/`X-Basic` rule in
`bli-app:rules`.

### Wire evidence: the dev HIP log

When something "does nothing" on a real gateway, the first question is what
the app sent and what came back. Do not ask the user for DevTools frames —
that took three rounds on one panel, and the frames are hard to copy. Build
the tool that shows the wire first, then ask for one screenshot or one copy:

- the panel template carries `src/dev/hipLog.tsx` — a tap on the SDK's own
  connection seam (`BliApp`'s `clientOptions.connect`) that records every
  line both ways, and `<HipLog />`, a small corner panel with Copy and
  Clear. Its doc comment has the three lines to add to `App.tsx`, all
  behind `import.meta.env.DEV`, so none of it reaches the `.blapp` (check:
  `grep -l "HIP log" dist/assets/*.js` finds nothing after `npm run build`);
- an app made before it: copy the file from the template, and its test
  `test/hipLog.test.tsx`.

Read it like this: `>` lines are ours, `<` the gateway's. `e OK c … 1`
means the driver took the command, not that the product did it; then put
our `c` line beside the command's declared arguments (`scripts/srt.mjs`)
before suspecting the product. A record that does not match the spec —
an item with fields missing — is captured raw from the log, then decoded:
never style around a format nobody has seen.

---

## 2. Mocked — no gateway at all

### bli-mockup: the whole app, no gateway

`npm run dev` with no `BLI_BOX` serves the real app against **bli-mockup**, a
gateway inside the Vite dev server (`bliMockup()` from
`@khimo/bli-app/mockup`, in `vite.config.ts`). It answers exactly what
an installed app may reach, the way the gateway does:

- **sign-in**: `HEAD /blgwpservices.json` with `X-Basic` mints `session` and
  `whoami`. Default account **demo / demo**
  (`BLI_MOCKUP_USER`/`BLI_MOCKUP_PASSWORD` to change it). A 401 carries
  `WWW-Authenticate: Basic`, as the gateway's does.
- **Request access** (`POST /a/edit/user`) is granted at once — no button.
- **terms**: `BLI_MOCKUP_TERMS=1` holds every request at 451 until they are
  accepted, so that path is exercised too.
- **HIP over `/ws/hip`**: filters, state queries, data queries, commands. Every
  command's effect is **echoed back as state** — the effect the SDK predicts
  for it (SRT table, or a single parameter naming a declared state). A command
  whose effect cannot be predicted runs and changes nothing; one that matches
  no resource answers `e OK c … 0`.
  **The state goes to the connections subscribed with `f`**, as on the
  gateway; the command's answer goes to the connection that sent it. A
  connection that only sends commands (a script's, a test page's) gets the
  answer and no state: subscribe it first if it must see the result.
- **state from the gateway's side**: `POST /__bli-mockup/push-state` with
  `{"address": "Area/Zone/TYPE/Name", "params": {"LEVEL": "40"}}` (a
  development control) sends that state to every subscribed connection, as a
  wall switch or another panel would; a requirement check calls it as
  `pushState(address, params)`.
- **a gateway restart**: `POST /__bli-mockup/restart` (a development
  control) ends every session — each session cookie is refused from then on
  and every HIP socket closes — and keeps the accounts, so the same password
  signs in again. The open app must come back by itself: with a password
  held (in memory, or remembered with "Keep me signed in") straight to its
  main screen, else to the SDK's sign-in screen; never the browser's own
  credential dialog. A requirement check calls it as `restart()`.
- **configuration changes**: `POST /__bli-mockup/reconfigure` (a development
  control, not a gateway endpoint) — with a document as the body to change the
  house, or none — bumps `revision` on the system resource and announces it
  over HIP, as the gateway does after an installer's edit.
- **cameras**: a snapshot is a drawn picture with the camera's name; the
  MJPEG is what a camera serves — `multipart/x-mixed-replace`, one response
  that never ends, a new picture each second — and the log says when one
  opens and when the client lets go (`MJPEG <name> closed after N pictures`),
  which is how a live view is seen closing it. HLS answers 404 unless
  `BLI_MOCKUP_HLS=<dir>` names a directory holding `index.m3u8` and its
  segments (the `hls` option; the ffmpeg line is in its doc comment), which
  is then every camera's stream. `BLI_MOCKUP_MEDIAMTX=1.21` serves it as
  mediamtx 1.21.1 and later (HLS sessions, 404 from a closed muxer) instead
  of the gateway's 0.23 (`bli-app:resources` → `cameras.md`).
- **one address, one state — on the real gateway's Dummy driver too.** A
  demo house built on a real gateway with the Dummy driver must give **every
  resource its own Address**: Dummy resources that share an address are one
  channel with one state, so changing one "moves all of them", and the app
  looks broken when it is not. bli-mockup keeps state per resource, so it does
  not show this; the gateway does.
- **anything else under `/a/`** — the model API above all — is refused with a
  log line naming the Content-Security-Policy, because once installed the
  browser would block it silently.

The house is `src/demoHouse.ts`, the same one the tests and `/demo.html` use.
`/bli-app:verify` serves the **built** app through the same mockup. A
verifier run takes about eight minutes: run it in the background with no
time limit, never wrapped in `timeout` (a run killed at 590 s left an empty
log).

When the user's dev server points at their gateway, take your own
screenshots from a second dev server on another port with no `BLI_BOX`
(mockup only), never by scripting their live house. Stop it by port when
done (`fuser -k <port>/tcp`).

### `/demo.html`: one screen over the test double

A second HTML entry, a second `main`, and the SDK's own test double:

```
demo.html            <script type="module" src="/src/demoEntry.ts">
src/demoEntry.ts     no JSX: the SDK's polyfills, applyDeviceProfile(), then start()
src/demo.tsx         start(): mounts the real panel over createMockBli
src/demoHouse.ts     the publishing document + the state to seed
```

Vite serves any `*.html` at the project root in dev, so `/demo.html` works with
no extra config.

**It is not in the build, and that is worth knowing rather than assuming.**
Vite's only build entry is `index.html`, so anything reachable *only* from
`demo.html` — `demoEntry.ts`, `demo.tsx`, `demoHouse.ts`, the whole `@khimo/bli-app/mock`
package — never enters the bundle graph. `dist/` holds `index.html` and its
assets, and the `.blapp` is packed from `dist/`. Verify it rather than trusting
it:

```bash
npm run build
ls dist/                              # index.html + assets/ only
grep -rl "createMockBli" dist/ || echo "dev-only, as intended"
```

The one way to break that is to name `demo.html` in
`build.rollupOptions.input`. Do not.

```tsx
// src/demo.tsx — demoEntry.ts (no JSX) applies the polyfills and the device profile, then calls start()
import { render } from '@solidjs/web';
import { createMockBli } from '@khimo/bli-app/mock';
import { Panel } from './App.jsx';          // the REAL panel, not a copy
import { DOCUMENT, INITIAL } from './demoHouse.js';

export function start(root: HTMLElement): () => void {
  const mock = createMockBli({ publishing: DOCUMENT, initialState: INITIAL });
  return render(() => <mock.Provider><Panel /></mock.Provider>, root);
}
```

Three rules, each of which has cost somebody an afternoon:

- **Mount the real components.** A demo that renders its own copies tests the
  copies. Export the panel body from `App.tsx` (the part inside `BliApp`) and
  mount *that*.
- **One mock, one Provider.** Each `createMockBli` is a gateway of its own;
  mount its `Provider` once. A control on the demo page (a button that pushes
  a state, say) finds the mock from inside with `useMockBli()`. Solid mounts
  once, so there is no double mount to guard against.
- **Extend the house when you add a screen.** If the mocked document cannot
  reach your new path, that path is untested no matter how many assertions
  surround it. Keep a test that mounts the demo house and asserts the things
  only a multi-product house can show.

### Making the house worth having

Build it deliberately mixed, so the awkward cases are always on screen:

- **two areas**, so zone names carry their area and the one-area shortcut is
  not the only path exercised;
- **both product dialects** — a Mozart `RENDERER` that declares everything, and
  a NetworkLink `AV renderer` with lower-case states and no transport at all;
- **a product group**, so the follower-exclusion rule is live;
- **one offline product**, one playing, one idle, one joined to another;
- **a `special` zone** with a macro or two.

The fastest honest way to build one is to **start from a real gateway's
document**: fetch `/blgwpservices.json` from a box you have, then replace the
serials, product JIDs and project name with invented ones. Keeping the *shape*
is the point — real documents publish no `specs` table, AV renderers publish no
`multiroomId` in configuration, and a synthetic document written from the spec
alone quietly disagrees with both.

There is a script for exactly that, and it does the scrubbing consistently —
including the id fragments installers put inside product names, which a
hand-edit always misses:

(`${CLAUDE_PLUGIN_ROOT}` is this plugin's root, two directories above this
file. In Codex it is not set: put the absolute path in its place.)

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/capture-house.mjs \
     --box <address> --user USER --password PASS \
     --out src/demoHouse.ts --project "Demo House"

# or from a document you already have
node ${CLAUDE_PLUGIN_ROOT}/scripts/capture-house.mjs \
     --file captured.json --out src/demoHouse.ts
```

It replaces the serial, the project name, the installer, the location and every
product JID — mapped consistently, so ids that referred to the same product
still do. Pass `--keep-ids` only for a document you own and are happy to
commit.

With `--box`, `INITIAL` is the house's **live state, for every resource that
reports one** — dimmers, shades, thermostats, GPIOs and the products alike —
read over HIP (one state query on `/ws/hip`, after signing in; Node 22). From
a document file, `--state <file>` reads the same from HIP state lines
(`r …` / `s …`, e.g. the template's dev HIP log). A renderer with no captured
state gets one plausible reading in the dialect that product speaks. The
values are kept exactly as the gateway sent them — `SETPOINT=30C`, a
`COLOR TEMPERATURE` that is a 0–100 warmth — which is the point: the demo
then disagrees with the spec where the gateway does. **Shape it**: one
playing, one joined to it, one offline. Read it before committing: live
values can carry names from the real house.

**Building the demo house on a real gateway's Dummy driver?** Give every
resource its own Address. Dummy resources that share one address are one
channel with one state: changing one changes all of them.

### Answering data queries

A content browser renders nothing until its queries are answered, and a query
with no answer resolves *empty* rather than hanging — so a panel that browses
nothing still renders, and the test still passes. Arm the answers:

```tsx
mock.answerQuery('SEARCH_RADIO_STATIONS', STATIONS);
mock.answerQuery('LIST_RADIO_FAVORITES', FAVOURITES);
// Honour the filter, or "Nothing found" is unreachable and every search
// looks like a hit.
mock.answerQuery('SEARCH', (params) => filterBy(params['filter'], params['type']));
```

Use the envelopes the gateway actually sends — radio replies
`results`/`totalCount` with `title`, `SEARCH` replies `items` with `name`,
favourites reply a bare array. Getting the envelope wrong in the mock hides a
parsing bug until the panel meets a real box.

### Seeing what went on the wire

Expose the mock's recorders on `window` in the demo so a browser session (or a
person) can check what a click actually sent:

```tsx
window.__cmds = () => mock.getCommands();
window.__queries = () => mock.getQueryCalls();
```

---

## 3. Which to reach for

- **"It does not work"** → live, and run the three curls first.
- **"It is accepted and nothing happens"** → the dev HIP log (§1, "Wire
  evidence"): our line against the declared arguments, then the product's
  state after it.
- **"Show me the panel"** → mocked. No credentials, no network, no house.
- **"It works here but not once installed"** → the CSP allowlist, not the
  dev server. See `bli-app:rules` §0–1.
- **"Only some products misbehave"** → mocked, with that product's real
  published shape copied into the house. See `bli-app:renderers`.
