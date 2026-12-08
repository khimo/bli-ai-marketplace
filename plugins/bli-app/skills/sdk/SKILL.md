---
name: sdk
description: The @khimo/bli-app API (Solid 2.0) — which primitive or typed façade answers which question, how the optimistic overlay works, and the shape rule (read inside tracking, never destructure a live part) that decides whether a panel updates at all and whether a wall panel stutters. Use when writing or reviewing any Solid panel code that reads state, sends a command, browses content, runs a data query, resolves a command argument's permitted values, wires up BliApp, or writes the entry module.
---

# The SDK surface

Eight entry points, and they are not interchangeable:

| import | what |
|---|---|
| `@khimo/bli-app` | the primitives (`useBli`, `create*`), **and** all of `./core` re-exported |
| `@khimo/bli-app/auth` | `BliApp`, sign-in, terms, `useSession`, `BliStartupNotice` — the only components the SDK ships |
| `@khimo/bli-app/core` | the engine with no Solid in the graph: what the entry module imports before anything renders |
| `@khimo/bli-app/polyfills` | what Solid's runtime needs on Chrome 68: imported **first**, by `src/entry.ts` |
| `@khimo/bli-app/virtual` | `createVirtualizer`, over `@tanstack/virtual-core` (an app dependency, only for an app that virtualizes) |
| `@khimo/bli-app/mock` | the test double: `createMockBli`, `useMockBli`, `mount`, `cleanup`, `settle`, `waitFor` |
| `@khimo/bli-app/mockup` | bli-mockup: a gateway inside the Vite dev server (Node only; `vite.config.ts`) |
| `@khimo/bli-app/vite` | `bliSolid()`: the Vite plugin that compiles the JSX with Solid's compiler (Node only) |

`solid-js` and `@solidjs/web` are **peer** dependencies, pinned exactly
(2.0.4). Never add them as dependencies of a package, and keep the app's pins
equal to the SDK's.

Read `references/packaging.md` for the vendored packages, the peers, the
Vite plugin and the two packaging rules that fail only on somebody else's
machine.

**Solid 2.0 idiom only.** The SDK matches the React edition's *capabilities*,
not its shapes: no `use*` hooks beyond the three context lookups (`useBli`,
`useSession`, `useMockBli`), no `isLoading`/`error` pairs, no listener APIs,
no compatibility aliases. An app written for this SDK is a Solid app. Porting
one from React: `references/primitives.md` has the whole name map, and the
`bli-app:react-to-solid` skill the procedure.

---

## 1. Which primitive

| the question | the primitive |
|---|---|
| what is in this house? | `useBli().index` → `index.areas`, `index.zonesOf(area)`, `index.zone(z)`, `index.byType(t)`: each read tracked |
| everything about one resource | `index.resource(a)`, `index.commandsOf(a)`, `index.statesOf(a)`, plus `createResourceState(a)` |
| every declared field, always defined | `createComputedState(address)` → accessor |
| the whole resource's state | `createResourceState(address)` → getters |
| **one** field | `createResourceField(address, name)` → accessor |
| send a command | `createResourceCommand(address)` → `send` (its result carries the `intent`), getters `pending`, `settled`, `isPending`, `lastError` |
| a typed device | `createDimmer` `createShade` `createButton` `createGpio` `createThermostat1SP` `createThermostat2SP` `createAlarm` `createCamera` `createMacro` `createRenderer`, or `createTypedResource` for whatever it turns out to be |
| a data query | `createDataQuery(address, query, params)` → async accessor, under `<Loading>` / `<Errored>` |
| what can this product browse? | `createContentProvider(address)` → `browseTabs` and the calls |
| search / browse, paged | `createContentBrowse(address, () => query)` |
| play something found | `createContentPlayer(address)` → `play`, `playAndConfirm`, `enqueue`, `canQueue`, `canQueueProvider(provider)` (offer "Add to queue" only where true) |
| who listens with whom; join, bring in, leave | `createExperiences()` (accessor), `createMultiroom()` → plans (`available` + `reason`) and actions; only products that share a multiroom type link (`isMultiroomCompatible`) |
| radio | `createRadio(address)` |
| the play queue | `createPlayqueue(address)` → `items`, `index`, `intendedIndex`, `playingIndex`, `jumpTo`, `following`, `leader` — see bli-app:resources `references/play-queue.md` |
| whose music plays here | `createPlaybackLeader(address)` → `following`, `leader` |
| product groups | `createProductGroups()` (accessor) → `hideFollowers`, `masterOf`, …; `createFollowerStatus(address)` — see bli-app:publishing `references/product-groups.md` |
| permitted values for an argument | `createParameterOptions(address, parameter)` → accessor |
| add/remove/move/hide a resource | `createEditing()` |
| is the link up? | `createConnection()` → getters `state`, `failure`, `lastError`; `retry()` — a failed first connect is retried by itself; a session that died (a gateway restart) is started again once from the password held, else `BliApp` goes to sign-in and ends the connection |
| how much motion and how many effects | `createDeviceProfile()` → getters `profile`, `override`; `setOverride`, `pulse` (bli-app:ui → `references/performance.md`) |
| the first document, as a wait of the panel's own | `createIndexWait()` → `pending`, `failed`, `slow`, `retry()` |
| a long list mounted a slice per task | `createProgressive(items, { slice })` |
| a long list, virtualized | `createVirtualizer` from `./virtual` |
| the raw pieces | `useBli()` → `client` `commands` `live` `resources` `index` `http` `optionCache` `loader`, and accessors `isLoadingIndex` `indexError` `indexVersion` `connection` |

Every address may be fixed or an accessor: `createRenderer(() =>
props.address)` follows the prop, compared by value. Full signatures, return
shapes and the React → Solid name map: `references/primitives.md`. Every
typed façade and its capability sub-objects: `references/facades.md`.

---

## 2. Read inside tracking

A Solid component **runs once**. What re-runs is the binding that read a
signal: a JSX expression, a memo, an effect's compute. So the rule that
decides whether a panel updates at all, and whether a wall panel stutters, is
where a value is read:

- **Read where it is drawn.** `createResourceField(lamp, 'LEVEL')().value`
  inside JSX re-runs that one text node when that one field moves, and
  nothing else re-runs. Read it at the top of the component body and the
  value is frozen at the first run (Solid warns in development).
- **Never destructure a live part.** `const { items } = createPlayqueue(a)`
  copies the value of the moment and never updates; `queue.items` read in
  JSX does. Methods (`send`, `retry`, `refresh`, `loadMore`, `jumpTo`) and
  the session's stable fields (`useBli().index`, `.resources`) may be
  destructured. Props, never: `props.address`, not `({ address })`.
- **No early return.** `if (!x()) return null` runs once, with the first
  value. Use `<Show when={x()} fallback={…}>`.
- **Per-resource reads stay inside the component that draws that resource.**
  A volume drag pushes state continuously; a tile that reads its own field
  re-runs alone. A question that is genuinely cross-resource ("which
  speakers play together?") is a memo over the few fields that answer it —
  `createExperiences()` is one — and its readers wake only when its result
  changes.

```tsx
function Level(props: { readonly address: ResourceAddress }) {
  const level = createResourceField(() => props.address, 'LEVEL');
  // Only this text node re-runs when LEVEL moves.
  return <span class="tile__level">{level().value}%</span>;
}
```

The shape rule in full (`<For>`, `class`, lowercase attributes, `omit` and
`merge`, effects, `onSettled`, `flush`, the entry module):
`references/primitives.md`, "The shape rule". `/bli-app:audit` flags a
live getter destructured off an SDK primitive, and asks about destructured
props and early returns.

---

## 3. Three values, not one

`createComputedState` and every `FieldValue` expose three things, and the
difference is the whole point:

- **`value`** — what to RENDER. Optimistic while a command is in flight,
  otherwise the gateway's value, otherwise a type-appropriate default.
- **`confirmed`** — what the DEVICE last actually reported. Unchanged by an
  overlay, so the two deliberately disagree while a command is pending — **that
  disagreement IS the pending state.**
- **`status`** — `unknown | confirmed | optimistic | stale`, which of those you
  are looking at.

An overlay leaves in exactly four ways — confirmed, superseded, rejected,
timed out — and all four drop the overlay without touching confirmed state.
Rolling back is *dropping* an overlay, not undoing an edit, so it cannot lose
data and cannot race an update arriving mid-rollback.

**Which commands get an overlay:** an app override (`BliProvider`'s
`optimisticRules`), then the built-in SRT table, then a heuristic (a command
with exactly one parameter whose name matches a declared state name), then
nothing. "Nothing" still tracks the command as pending — a control can draw
it in flight or disable — but overlays no value. Never guess.

That heuristic is why **a spaced vendor command usually gets no overlay**:
`"Volume level"` takes `Level`, and no state is called `Level`. See
`bli-app:renderers`.

**Acknowledged is not done.** `send` resolves on the acknowledgement; the
command is done when its target state arrives. Draw the command's `intent` at
once in an in-flight style, and as done only when the field gets there
(bli-app:ui, "Visual first").

---

## 4. Traps

- **A façade is one object for its life**, and every getter on it is a
  tracked read. There is no "new identity per push" to key an effect on: read
  the getter you mean inside the effect's compute. The façades' `subscribe`
  and `subscribeToField` throw, saying to read reactively.
- **Asynchronous reads are async memos, not flags.** `createDataQuery`,
  `createParameterOptions` (when a query must answer), `createContentBrowse`
  and `createPlayqueue` are pending under `<Loading>` until their first
  answer, and a first failure goes to `<Errored>`. There is no `isLoading`
  or `error` to branch on: `isPending(() => browse.items)` says a newer
  answer is on its way while the last stays on screen. Give every
  `<Loading>` a skeleton of what will be there, never nothing.
- **Abandoned data queries are aborted for you.** An outstanding query keeps
  absorbing the gateway's id-less fragments, so a superseded search would
  break its successor. The primitives abort the old request when the
  arguments change or the owner goes; a façade's own `query`, `searchPage`
  or `browsePage` called by hand takes a `signal`, and aborting it from
  `onCleanup` is the caller's job.
- **To turn a query off, unmount it** (`<Show when={…}>`). There is no
  `enabled` option.
- **Writes go in event handlers or `onSettled`**, never in a component body,
  a memo or an effect's compute: Solid refuses a write from inside an owned
  scope in development.
- **A write is drawn at the next flush**, not at once. In a test, and before
  measuring the DOM or moving the focus, call `flush()` (the mock's controls
  already do).
- **`BliApp` exposes no `optimisticRules`.** If a panel needs an overlay the
  SDK does not derive, drop to `createBliAuth` + `createServiceAgreement` +
  `BliProvider` and arrange them yourself — the documented escape hatch — or
  hold the value in the control while the pointer is down and defer to the
  live state on release.
- **`index.meta.configurationEdition`** gates `createEditing().canEdit()`.
  Assume `true` when the document omits it; that is what the spec says.
- **An `AV renderer` is assumed to support MULTIROOM** even when it lists no
  capability. `index.hasCapability` already knows; do not re-implement it.

---

## 4b. Content providers

Who searches a provider type X for a RENDERER (the CONTENT_PROVIDER contract
§6): the RENDERER itself when it searches X; else a standalone
`CONTENT_PROVIDER` resource whose `providerType` is X, when one of the
RENDERER's visible SOURCEs plays X and the user can access the provider's
zone; else nobody. Search and browse go to that host; play and queue always go
to the RENDERER.

**Use `createContentProvider(renderer).browseTabs`** (outside a component,
`browseTabs(index, renderer)`). Each tab is `{ providerType, label, host,
standalone, canSearch, canBrowse }`. Never read `contentProviderTypes` or
`providerType` yourself, never search on another product, never show a
`CONTENT_PROVIDER` as a device (`isStandaloneProvider`). `/bli-app:audit`
flags all three.

```tsx
const provider = createContentProvider(() => props.renderer);
const player = createContentPlayer(() => props.renderer);
const tabs = () => provider.browseTabs.filter((tab) => tab.canSearch);
const results = createContentBrowse(() => props.renderer,
  () => ({ mode: 'search', providerType: active(), filter: term() }));  // sent to the tab's host
// …
<Loading fallback={<RowsSkeleton />}>
  <For each={results.items}>{(item) => (
    <button type="button" class="row" onClick={() => void player.play(item)}>{item.name}</button>  // always on the RENDERER
  )}</For>
</Loading>
```

Detail: `bli-app:renderers` → `references/content-routing.md`.

---

## 5. The session, and why it is a component

`BliApp` is the one place the SDK ships UI, because everything it does is
mandatory, identical in every panel, and fails in ways nobody can diagnose:

- fetch anything before the session is verified → the browser opens its own
  credential dialog and the promise never settles;
- send cookies to a BASIC route on a dead session → `/blgwpservices.json`
  and `/a/edit/serviceAgreement` answer `401` with `WWW-Authenticate: Basic`,
  and the browser opens its dialog. No header the page sets prevents it —
  measured in Chrome, `X-Basic Og==`, `Basic Og==` and a wrong password all
  hang; only omitting cookies, or an `X-Basic` challenge, returns to script.
  The SDK's `Api` asks the session first, with `GET /a/webview/_/_/CAMERA/_/_`
  (an X-Basic route: 401 dead, 404 live), and on a 401 goes to sign-in
  without touching the BASIC route. A request an app makes to those routes
  with cookies must do the same, or go through the `Api`; static files under
  the app's own `/apps/<id>/`, `/blob/` and `/a/webview/` need nothing;
- mount the provider before sign-in → the socket is refused;
- forget the terms callback → a `451` hangs every request in silence.

```tsx
<BliApp deviceName="my-panel" fallback={<PanelSkeleton />}>
  <Panel />
</BliApp>
```

**The panel mounts after the first document.** `fallback` is shown from the
session check until the first publishing document is in, then the panel
mounts once, with the whole house; the fallback is mounted once and held
across both waits. So `fallback` is a skeleton of the app's frame, never
nothing and never a lone spinner (without one, `BliApp` shows
`BliStartupNotice`, unstyled). The wait is bounded by `indexWaitMs` (default
`INDEX_WAIT_MS`, 2000 ms; `Infinity` waits as long as the load takes), after
which the panel mounts with the document still loading and draws its own
skeleton. `mountBeforeIndex` opts out. While the terms are pending the panel
mounts at once: the gateway holds the document until they are accepted.
`delivery` (`'frame'` by default, `'sync'`, `'leading'`, or a
`DeliveryScheduler`) says when components hear about state. The numbers and
the choices: `bli-app:ui` → `references/performance.md`.

**A slow gateway.** Over a remote link both waits can take long enough that a
still screen reads as a hang. `useSession().startup` says where the start is
(`phase`: `'checking'` or `'reading'`), whether it has become `slow` (after
`slowAfterMs`, default `SLOW_AFTER_MS`), and offers `retry()` and, while
checking, `signIn()`; `BliStartupNotice` (its texts replaceable through
`DEFAULT_STARTUP_TEXTS`) is the default fallback that uses them. Inside the
panel, `createIndexWait()` is the same wait for a "reading the house" screen
of its own.

Every piece is still reachable: pass your own `api`, `wsUrl`, `filter` or
`clientOptions`; replace either dialog with `login` / `terms`; or drop to
`createBliAuth`, `createServiceAgreement` and `BliProvider` and compose it
yourself.

**Keep me signed in.** The sign-in screen offers it. With it on, the device
remembers the user name and password once the gateway has accepted them, and
the next cold start with no live session signs in with them before any
sign-in screen. There is one entry per gateway origin, so one sign-in covers
every custom app on the device. `BliApp keepSignedIn` sets where the choice
starts: off by default (phones, computers), on in the TV template. It is
cleared on sign-out, on a sign-in with it off, and on a `401` for those
credentials. Anything transient (5xx, unreachable, timeout) keeps it. It
also brings an open app back after a gateway restart: the dead session is
started again once from it, with no sign-in screen (and from the password
still in memory when one is, whether or not it was kept). A `login` screen
of the app's own must offer it too: `auth.keepSignedIn`,
`auth.setKeepSignedIn()`, shown only when `auth.canKeepSignedIn`.
`credentialCache={null}` removes it. **Security:** the password is stored
readable. Every custom app on the same gateway can read it (shared origin),
and so can anyone holding the device. That is why it is opt-in.

**Sign-out is in every app**: `useSession().auth.signOut()`, behind a control
the template already draws. An app without one exists only on its author's
written request, recorded in its README.

The test for whether something belongs in the SDK rather than the app:
**mandatory**, **identical in every panel**, and **fails in a way the author
cannot diagnose from what they see**. All three, or it belongs in the app.

---

## 6. The entry module

`src/entry.ts`, with **no JSX**, is the module `index.html` loads. Its
imports run in order, each before the module's own lines:

```ts
import '@khimo/bli-app/polyfills';                  // 1. first: Chrome 68
import { applyDeviceProfile } from '@khimo/bli-app/core';
import { start } from './main.jsx';                             // 2. only DEFINES start()

applyDeviceProfile(document.documentElement);                   // 3. data-tier & co. on <html>
start(document.getElementById('root')!);                       // 4. render(() => <App />, root)
```

- **Polyfills first, from a module with no JSX.** Solid's compiler hoists
  its `@solidjs/web` imports above a `.tsx` module's own, so a polyfill
  imported at the top of `main.tsx` runs after Solid, whose development build
  reads `globalThis` as it is evaluated — which Chrome 68 lacks.
- **`main.tsx` exports `start()` and renders nothing at import.** A module
  that rendered as it was imported would render before step 3.
- **The device profile before `render()`**, so the very first paint already
  draws for this device; called later, the first paint flashes.
  `/bli-app:audit` flags an entry that renders first (`no-device-profile`).
- Nothing wraps the app to mount it twice in development: Solid has no such
  mode, and nothing mounts twice.
