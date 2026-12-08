# Primitive reference

Signatures, return shapes, the shape rule, and what every React SDK name is
here. Read the part you need; do not read the file.

All addresses are `ResourceAddress = { area, zone, type, name }` — the four
segments of the HIP path, verbatim from the publishing document. Every
primitive takes an `AddressInput`: a fixed address, or an accessor to one
(`() => props.address`). A fixed one costs nothing; a changing one is read
inside the primitive's own memos and compared by value, so a new object
naming the same resource wakes nothing, and a primitive given an accessor
follows the resource it names. Pass the accessor, not its value: a Solid
component runs once, so `createRenderer(props.address)` keeps the first
address for good.

What the shapes below mean:

- `Accessor<T>` — call it where it is read: `field().value`.
- an object of **getters** (`{ readonly items; … }`) — a live object, as a
  store is: read `queue.items` in JSX or a memo, never copy a live part out.
- **async** — pending under `<Loading>` until the first answer; a first
  failure goes to `<Errored>`; later answers replace it while the last one
  stays on screen (`isPending(() => x())` says one is on its way).

---

## The shape rule

What makes a Solid 2.0 component correct, and what `/bli-app:audit` and
the reviewer look for.

### Reads

- **Read inside tracking.** A JSX expression, a `createMemo`, and the
  *compute* (first) function of `createEffect` track what they read; a
  component body, an event handler and a `<For>`/`<Show>` callback body do
  not. A value read in a non-tracking place is the value of that moment,
  for good. Solid warns in development about a top-level reactive read;
  wrapping it in `untrack` keeps the stale value and only hides the warning.
- **Never destructure a live part.** These are getters on the SDK's
  objects, and a copy is frozen: `state`, `failure`, `lastError`,
  `isPending`, `pending`, `settled`, `fields`, `isStale`, `profile`,
  `override`, `items`, `pages`, `total`, `status`, `hasMore`, `following`,
  `leader`, `browseTabs`, `canClear`, `canEdit`, `canQueue`, `canSearch`,
  `canBrowse`, `canReorder`, `canList`, `canListFavorites`,
  `canSearchRadio`, `slow`, `failed`, `phase`, `playingIndex`,
  `isSignedIn`, `identity`, `checking`, `error`, `needsReauth`,
  `secondsRemaining`, `isFollowing`, `master`, `rootMaster`, `version`,
  `available`, `keepSignedIn`, and the like. Methods (`send`, `retry`,
  `refresh`, `loadMore`, `jumpTo`, `setOverride`, `pulse` …) and
  `useBli()`'s fields (stable for the session; what moves is an accessor)
  may be destructured.
- **Never destructure props.** `props.name`, read where it is used. To pass
  a subset on, `omit(props, 'class', 'style')`; to give defaults,
  `merge({ size: 'm' }, props)` (`undefined` in a later source overrides,
  it does not skip). There is no `splitProps` or `mergeProps`.
- **Props are values at the call site**: `<Tile level={level()} />`, not
  `<Tile level={level} />`.
- **No early return.** `if (!ready()) return <Skeleton />` runs once. Write
  `<Show when={ready()} fallback={<Skeleton />}>…</Show>`; `<Switch>` /
  `<Match>` for several branches.

### Lists and boundaries

- **`<For each={list}>{(item, i) => …}</For>`**, never `list.map(…)` in
  JSX: `.map` rebuilds every row on every change. Keyed by identity by
  default (the item raw, the index an accessor `i()`); `keyed={false}` gives
  an item accessor and a fixed index (the old `<Index>`); `keyed={(x) =>
  x.id}` keys by value. Read an item accessor in JSX, not at the top of the
  callback (the callback body is not a tracking scope).
- **`<Loading fallback={…}>`** around async reads (it replaces
  `Suspense`); `on={key()}` makes a changed key show the fallback instead
  of keeping the last answer. The fallback is a skeleton of what will be
  there, sized as it will be — never nothing (`blank-loading-state`).
- **`<Errored fallback={(error, reset) => …}>`** for an async read that
  failed (it replaces `ErrorBoundary`); `error` is an accessor; `reset`
  asks again. A boundary heals by itself once a re-asked read answers.
- **`isPending(() => x())`** — true while a *change* to `x` is in flight
  (a new argument, `loadMore()`), with the last answer still shown. A bare
  `refresh(x)` re-asks the same question quietly.

### Markup

- **`class`**, never `className`; conditional classes as an object or array:
  `class={['row', { 'is-pending': cmd.isPending }]}`. No `classList`, no
  string concatenation over conditions.
- **Built-in attributes lowercase**: `tabindex`, `readonly`, `maxlength`,
  `for`, `autocomplete`; event handlers stay camelCase (`onClick`,
  `onKeyDown`, `onInput`). A text field listens to `onInput` (there is no
  React-style `onChange` per keystroke).
- **Event handlers bind once.** `onClick={cond() ? a : b}` picks one at
  mount; decide inside a stable handler: `onClick={(e) => (cond() ? a :
  b)(e)}`.
- **Refs are functions**: `ref={(el) => (box = el)}`, or `let box!:
  HTMLDivElement; … ref={box}`; several as an array, `ref={[a, b]}`. There
  are no ref objects.
- **Boolean attributes are presence**: `disabled={!cmd.canSet}`.

### Effects and lifetime

- **`createEffect(compute, apply)`** — two functions, always. `compute`
  tracks and returns a value; `apply(value, previous)` does the side effect
  untracked and may return a cleanup, run before the next `apply` and on
  disposal. `{ defer: true }` skips the first run.
- **`onSettled(() => { …; return cleanup })`** — once the component has
  settled: start a timer, add a listener, measure the DOM. It replaces
  `onMount`; the returned function is its teardown. `onCleanup(fn)` for a
  teardown alone.
- **Writes go in event handlers or `onSettled`**, never in a component body,
  a memo or an effect's compute (Solid refuses in development).
- **`flush()`** applies pending writes now. Solid draws a write at the next
  microtask; call `flush()` before measuring the DOM, before moving the
  focus onto a row a write just rendered, and in tests before asserting.
- **`refresh(accessor)`** asks an async memo again (the SDK's async
  primitives also offer their own `refresh()` where they have one).

### The entry module

`src/entry.ts`, no JSX: `import '@khimo/bli-app/polyfills'`
first, then `applyDeviceProfile` from `@khimo/bli-app/core`, then
`start()` imported from `main.tsx`, which calls `render(() => <App />, root)`
from `@solidjs/web` and renders nothing at import. The SKILL, §6, says why
each step is where it is. Nothing mounts twice in development: Solid has no
double-mount mode.

---

## Coming from the React edition

Every React SDK name has its Solid counterpart, capability for capability,
in the port skill: `bli-app:react-to-solid` →
`references/react-to-solid.md` (with `/bli-app:from-react`
to port a whole app). Both editions share the engine — HIP, the publishing
document, the façades, the content protocol, the device profile — exported
unchanged by both and by each one's `./core`; only the layer a component
touches differs. Here, `use*` is only a context lookup (`useBli`,
`useSession`, `useMockBli`); every reactive primitive is `create*`.

---

## Publishing

```ts
const { index, isLoadingIndex, indexError, indexVersion, refreshIndex } = useBli();
index.areas                     // readonly Area[]          (tracked)
index.zonesOf(area)             // readonly Zone[]
index.zone(zoneAddress)         // Zone | undefined
index.resource(address)         // Resource | undefined     (tracked per resource)
index.commandsOf(address)       // CommandDescriptor[]
index.statesOf(address)         // StateDescriptor[]
index.byType(type) / byHint(hint) / byCapability(c) / globalZone() / apps
isLoadingIndex(): boolean        indexError(): Error | undefined
createProductGroups(): Accessor<ProductGroups>   // groups, masterOf, rootMasterOf, followersOf,
                                                 // isFollower, isMaster, hideFollowers(list, { keep })
createFollowerStatus(address): { master, rootMaster, isFollowing }   // getters, live
```

`index` is the whole document, normalised, and live: a new document wakes
only the readers of what changed in it. See the `bli-app:publishing`
skill for what it can answer.

---

## State

```ts
createResourceState(address): ResourceStateView
// getters { address, fields: Record<string, FieldValue>, isPending, isStale, lastEventAt }

createResourceField(address, field): Accessor<FieldValue>
// { value, status, confirmed, updatedAt, pending? }
// status: 'unknown' | 'confirmed' | 'optimistic' | 'stale'

createComputedState(address): Accessor<ComputedState>
// { values, confirmed, status, complete, missing } — every DECLARED field,
// always defined, with a type-appropriate default before anything arrived.
```

**`updatedAt` moves only when the value moves.** The gateway answers every
change with the whole state line — unchanged fields included — and repeating
a value does not touch its `updatedAt`. That is what makes "whichever of
`COLOR` / `LEVEL` changed last wins" decidable: compare the two fields'
`updatedAt`. It is also renewed when a value that went `stale` on a dropped
link is confirmed again after the reconnect. `0` means never reported.

---

## Commands

```ts
createResourceCommand(address): {
  send(command: string, params?: CommandParams, options?: ExecuteOptions): Promise<ExecuteResult>;
  readonly isPending: boolean;
  readonly pending: readonly PendingInfo[];   // every command in flight: { command, phase, intent, expiresAt }
  readonly settled: Settlement | undefined;   // how the last one sent HERE ended: { command, outcome, intent, reason? }
  readonly lastError: Error | undefined;
}
// ExecuteResult: { commandId, executionCount, intent }
```

`send` rejects on failure — including `e OK c <msg> 0`, which is zero
executions and therefore a failure. Catch it or the panel will report success.

**Acknowledged is not done.** `send` resolves on the acknowledgement; the
command is done when its target state arrives. Every command carries its
**intent** — the state it asked for: `{ PLAYQUEUE_INDEX: 3 }` for
`SET_INDEX INDEX=3`, `{ MULTIROOM_ORIGIN: id }` for `LINK`,
`{ VOLUME: 30 }` for `SET_VOLUME`. It is on `send`'s result, on
`pending[].intent`, and on `createResourceField(address, state)().pending.intent`
for every state the command aims at. Draw the intent at once in an
in-flight style; draw the target as done only when the field's value gets
there (bli-app:ui, "Visual first"). `phase` is `'sent'`, then
`'acked'`.

The value itself is overlaid (`status: 'optimistic'`) only where the result
is certain — a value the command sets directly, a fader under the finger.
`SET_INDEX` and `LINK` are intent only: the value stays what the product
reported. `settled.outcome` says how it ended: `confirmed` (it got there),
`rejected` (the gateway refused; `reason` when it said why — `LINK_RESULT`
does), `timedout` (acknowledged, and it never got there: the control returns to
what the product reports, and the app logs the unmet condition — never a
visible label, `bli-app:ui` §0d), `superseded` (the product reported something else) or
`cancelled` (the link dropped, or a newer command replaced it). `settled`
reports only the commands sent through this primitive; another control's
command on the same product is in `pending` but never here. The session's
last settlement for a resource, whoever sent it, is
`useBli().live.lastSettlement(address)`.

For a *declared* command that may be compound, prefer the façade's
`runNamed(name, params)` / `run(descriptor)`: a compound is sequenced and any
gateway-declared delays are honoured. A bare `send` runs one step.

```tsx
function Scene(props: { readonly address: ResourceAddress; readonly label: string }) {
  const cmd = createResourceCommand(() => props.address);
  // A failure is logged with what was not met, never drawn: the tile simply stops being in flight.
  const fire = () => void cmd.send('FIRE').catch((e: unknown) =>
    console.warn(`[bli] ${props.label}: FIRE failed: ${e instanceof Error ? e.message : String(e)}`));
  return (
    <button type="button" class={['scene', { 'is-pending': cmd.isPending }]}
            aria-busy={cmd.isPending ? 'true' : 'false'}
            onClick={fire}>
      {props.label}
    </button>
  );
}
```

---

## Typed façades

```ts
createTypedResource(address): GenericResource   // whatever it turns out to be
createDimmer       createShade        createButton     createGpio
createThermostat1SP createThermostat2SP                createAlarm
createCamera       createMacro        createRenderer
```

Every façade extends `GenericResource`, which never hides anything:

```ts
resource.command(name, params?)      // any command, declared or not
resource.run(descriptor)            // a published descriptor, compound-aware
resource.runNamed(name, params?)
resource.query<T>(name, params?, { signal })
resource.field(name)                // FieldValue (tracked)
resource.raw(name)                  // the value, uncoerced
resource.computed                   // ComputedState
resource.has(capability)            // case-insensitive
resource.configString(key) / configList(key) / configNumber(key)
resource.commands / states / queries / capabilities / definition
resource.online                     // FieldValue<boolean> — not a boolean: read .value
resource.isPending / isStale        // boolean
```

Every getter is a tracked read, so `dimmer.level.value` in JSX follows the
level. `subscribe` / `subscribeToField` throw here: read reactively instead.
`useBli().resources` builds a façade for **any** address without a
primitive — how a handler acts on a resource it does not draw:

```ts
const { resources } = useBli();
await resources.renderer(address).playContent(item);
await resources.generic(address).command('STANDBY');
```

Details of each façade's capability sub-objects: `facades.md`.

---

## Queries

```ts
createDataQuery<T>(address, query: MaybeAccessor<string>, params?: MaybeAccessor<CommandParams>): Accessor<T>  // async
```

Pending under `<Loading>` until the link is up and the gateway has answered;
a refusal goes to `<Errored>`. A query sent before the link is up would be
refused outright, so the link is waited for inside the question — and a lost
link is still drawn at once, because the memo never reads it. A question the
link took down is asked again once it is back; an answer it has is kept, and
stays shown when the link fails for good. Asked while the link has failed for
good, it fails with an error named `LinkFailedError`. A new argument (by
value) is a transition: the last answer stays until the next lands
(`isPending(() => answer())`). A superseded query is aborted. `refresh(answer)`
asks again.

FIXME: `LinkFailedError` is not exported by the SDK, so an `<Errored>`
fallback can tell it apart only by `error().name === 'LinkFailedError'`.

```tsx
const apps = createDataQuery<{ name: string }[]>(() => props.address, 'LIST_APPLICATIONS');
<Errored fallback={(error, reset) => <p class="note">Not available. <button type="button" onClick={reset}>Retry</button></p>}>
  <Loading fallback={<RowsSkeleton rows={4} />}>
    <For each={apps()}>{(app) => <div class="row">{app.name}</div>}</For>
  </Loading>
</Errored>
```

---

## Content

**Browse tabs come from `browseTabs`, never from the configuration.** Who
searches a type for a RENDERER: the RENDERER itself; else a standalone
`CONTENT_PROVIDER` of that type its visible SOURCEs play (zone rule applied);
else nobody. Never search on another product; never list a CONTENT_PROVIDER as
a device (`isStandaloneProvider`). Play is always on the RENDERER.

```ts
createContentProvider(address): {
  readonly browseTabs: readonly BrowseTab[];   // THE tabs to draw, in order (radio last):
                                               // { providerType, label, host, standalone, canSearch, canBrowse }
  readonly providers: readonly string[];       // the RENDERER's types + radio, then the types a
                                               // standalone CONTENT_PROVIDER searches for it
  readonly available: boolean;
  readonly canSearch: boolean;                 // declares SEARCH (the RENDERER itself)
  readonly canBrowse: boolean;                 // declares BROWSE (the RENDERER itself)
  readonly canSearchRadio: boolean;
  canSearchProvider(p) / canBrowseProvider(p)  // for one provider, wherever its queries go (tracked)
  providerAddress(p)                           // where p's SEARCH/BROWSE go; play stays on the RENDERER
  search(q) / browse(q) / details(q)
  searchPage(q, { signal }) / browsePage(q, { signal })   // normalised pages
  play(item)
}

createContentBrowse(address, query: MaybeAccessor<ContentBrowseQuery | undefined>, { pageSize? }): {
  // query.mode: 'browse' | 'search' — say which. Favourites are BROWSE with no
  // id (never an empty search, never `id=`); without a mode a non-empty id browses.
  readonly items?: readonly ContentItem[];     // async: under <Loading> until the first page
  readonly pages: readonly (readonly ContentItem[])[];
  readonly total?: number;
  readonly status?: 'ok' | 'empty' | 'unsupported' | 'failed' | 'needsReauth';
  readonly failure?: ContentFailure;           // a later page that failed, rows kept:
                                               // { kind: notDeclared | badRequest | refused | timeout
                                               //   | disconnected | aborted | error, code?, error }
                                               // a refusal is never 'unsupported'
  readonly needsReauth: boolean;               // the cloud link lapsed — NOT an empty library
  readonly hasMore: boolean;
  loadMore(): void; refresh(): void
}
// A first page that fails goes to <Errored>; contentFailureOf(error) types it.
// A new query (by value) starts again from its first page, as a transition:
// the last results stay until it lands, or <Loading on={query()}> shows the fallback.

createContentPlayer(address): {
  play(item, options?): Promise<ExecuteResult>;        // resolves on the ack, not the outcome
  playAndConfirm(item, options?, { timeoutMs? }): Promise<AddOutcome>;
      // queued | nothingQueued | unverifiable (PLAY_NOW onto a non-empty
      // queue that did not grow, or a tuned route)
  enqueue(item, options?): Promise<ExecuteResult>;
      // refused, nothing sent, for a provider this product does not queue
  readonly canQueue: boolean;                         // it has a play queue at all
  canQueueProvider(provider: string): boolean;
      // it queues this provider: never radio; ADD_ITEM declared and the
      // provider published, or one the standard always queues; a published ADD_ITEM spec decides alone
}

createRadio(address): {
  available, canSearch, canListFavorites,     // getters
  search(term, { signal }),   // one page; hasMore false (OFFSET/COUNT are ignored by the product)
  favorites({ signal }),
  metadata(stationId),        // STATION_ID required; refused before sending without it
  tune({ id, providerType? })
}

createPlayqueue(address): {                   // async: items/total under <Loading> until the first list
  items?, total?, version?,
  index?,          // PLAYQUEUE_INDEX as the product reports it — never predicted
  intendedIndex?,  // the row a jump in flight asked for
  playingIndex?,   // index, only while that row is what NOW_PLAYING shows
  failure?,        // a re-read that failed, the last list kept
  jumpTo(index): Promise<ExecuteResult>,   // resolves on the ack, not the move;
                                           // refuses on a follower, before sending
  remove(index), move(from, to), clear(),  // same follower guard; declared-checked
  add(item, options?): Promise<AddOutcome>,  // queued {added, version} | nothingQueued | unverifiable
  canClear, canList, canReorder,
  following, leader?,  // following another product's experience: show the leader's queue instead
  refresh()
}

createPlaybackLeader(address): { following, leader?: Resource }   // getters, from SELECTED_SOURCE

createExperiences(): Accessor<readonly Experience[]>   // { key (the leader's JID), leader?,
                                                       //   members, followers, sourceId? }
createMultiroom(): {
  joinPlan(joiner, experience), expandPlan(leader, target), leavePlan(product),
      // { available: true, command, params } | { available: false, reason }
      // unavailable when the two share no multiroom type ("… share no multiroom type")
  join(joiner, experience, { timeoutMs? }), expand(leader, target, …), leave(product, …),
      // Promise<{ status: 'done' } | { status: 'notDone', reason? }>
}
```

The queue is read once the link is up and again only when
`PLAYQUEUE_VERSION` moves, the session reconnects, the product comes back
online, or on `refresh()` — never on a volume tick. Two views of one queue
share one read, and a reopened queue screen draws from the session's cache at
once. Every re-read is asked in a frame of its own, so the push that asks for
it is never held behind the answer. The address may be an accessor: the queue
that follows the leader.

Multiroom, the rules: a JID is the text after the first `:` (`jidOf`), and
JIDs compare by equality. Join with the experience's `sourceId`, unchanged
(never compose or translate a prefix); bring in with the target's device JID.
Two products link only when their published `multiroomTypes` share a type —
`commonMultiroomType(a, b)` and `isMultiroomCompatible(a, b)`; a product
publishing none counts as `beoLink`. List only targets whose plan is
available, and show the plan's `reason` on a disabled control.
`LINK_RESULT SUCCESS=false` is provisional. Details: the
`bli-app:renderers` skill, §3, "Who can link with whom".

Queue entries are normalised: a field the product does not know is absent,
and `id` is the product's queue-entry id — never a title, never an
`ADD_ITEM` `ID`. A bare entry that plays is named from `NOW_PLAYING*`, under
guards, and keeps that name. Building a queue view: bli-app:resources
→ `references/play-queue.md`.

`ContentItem` is `{ type, name, id, images?, url?, artist?, album?,
description?, trackNumber?, items?, providerType? }` — images ordered smallest
to largest.

**`play` decides tuned-vs-queued for you**, and that decision is not
optional: radio is tuned with `SET_CONTENT_ID`, a provider the product queues
(`canQueueProvider`) goes through `ADD_ITEM` (or the NetworkLink `Playqueue
add …` form), anything else is tuned — and an explicit `enqueue` of it is
refused rather than replace what plays. Never keep a provider list in the
app: bli-app:renderers → `references/content-routing.md`, "Queued or
tuned". Radio is routed before `playNow` is considered — so `enqueue` on a
station plays it immediately. Do not offer a Queue button for a station.

---

## Argument values

```ts
createParameterOptions(address, parameter: MaybeAccessor<ParameterDescriptor | undefined>):
  Accessor<readonly ResolvedOption[]>
```

Resolves from the cheapest source that can answer: values already on the
descriptor, then the publishing document (`sources`, `customCommands`,
`zones`), then a HIP data query through the session's option cache (pickers
sharing a query share one request). Nothing else is ever consulted.
Synchronous unless a query must answer; then it is async, with
`createDataQuery`'s link rules: options it has stay shown with no error when
the link fails for good; with none, the failure goes to `<Errored>`, and
once the link is back it is asked again. A new document asks again quietly,
the old options shown until the new ones land.

---

## Editing

```ts
createEditing(): {
  readonly canEdit: Accessor<boolean>;   // index.meta.configurationEdition
  add(target), remove(target), move(from, to), show(address), hide(address)
}
```

---

## Connection and context

```ts
createConnection(): { readonly state: ConnectionState; readonly failure?: ConnectFailure;
                      readonly lastError?: Error; retry(): Promise<void> }
// state:   'idle' | 'connecting' | 'connected' | 'reconnecting' | 'failed'
// failure: { reason, status?, retryAfterMs?, message } — why the last attempt
//          failed, while not connected
```

**A failed first connect is retried by itself.** A gateway whose user has
every HIP session taken answers the handshake 503 "too many HIP sessions"
with `Retry-After`. Any failed attempt — first connect or reconnect — goes
to `reconnecting` and is tried again with a bounded back-off (250 ms
doubling to 30 s by default, `backoff` in `clientOptions`), waiting at least
the `Retry-After` when the transport can see it (capped at five minutes). A
failed handshake opens no session, so a retry adds none.

`failed` is reached only by a **401** or a **403** (`reason:
'unauthorized'`, never retried), or when `maxReconnectAttempts` runs out.
`status` tells the two apart, and they want different screens: a 401 is a
session that is not good, and signing in owns it; a 403 is the gateway
refusing the page's origin, which no sign-in fixes. `retry()` tries at once,
from any state.

| reason | means |
|---|---|
| `busy` | 503, e.g. too many HIP sessions; `retryAfterMs` from `Retry-After` |
| `unauthorized` | 401 (no session) / 403 (origin refused) — not retried; read `status` |
| `refused` | another HTTP answer, or nothing listening |
| `unreachable` | no answer: no route, a timeout, or a browser that knows it is offline |
| `unknown` | the transport did not say |

**A browser never says.** Its WebSocket reports a refused handshake as an
error and a close with code 1006 — no status, no headers — so in a page every
failure is `unknown` (or `unreachable` when `navigator.onLine` is false), a
503 and a 401 look alike, and both are retried.

**A session that dies under an open page comes back by itself** — a gateway
restart, which is routine. `BliApp` tells it from a busy gateway: on a failed
attempt it calls `auth.renewSession()`, which asks the cookie itself.

| the cookie | what happens |
|---|---|
| live | the link is down for another reason; the client keeps backing off |
| dead, a password in memory or remembered ("Keep me signed in") | the session is started again once, through the same verified path as signing in, and the link is retried at once — no sign-in screen |
| dead, that password refused | the remembered one is forgotten; the sign-in screen, with the error |
| dead, nothing held | the sign-in screen |
| no answer, or a 5xx while signing in again | nothing changes; the next failed attempt asks again |

One renewal per failure episode. On the sign-in screen `BliApp` **ends the
HIP client for that gateway**, so nothing keeps retrying behind it; signing
in starts a fresh one.

`renewSession(): Promise<'live' | 'renewed' | 'transient' | 'signed-out'>` is
on `createBliAuth()` for a panel that composes `BliProvider` with its own
auth: call it on a failed HIP attempt whose `failure.reason` is `unknown` or
`unauthorized`, `retry()` the client on `renewed`, and keep to one per
episode. On sign-out, call `useBli().client.disconnect()` before the
provider goes away: the client belongs to the page, not to the provider.

```ts
useBli(): BliSession
// stable for the session: client, http, optionCache, commands, live, resources, loader, index, published
// accessors:              indexVersion(), isLoadingIndex(), indexError(), connection()
// method:                 refreshIndex()
```

Destructuring `useBli()` is safe: nothing on it is a value that would
freeze.

---

## The device profile

```ts
createDeviceProfile(controller?): {
  readonly profile: DeviceProfile;      // tier, motion, override, supports, capability, reasons (tracked)
  readonly override: EffectsOverride;   // 'auto' | 'full' | 'reduced': the app's Effects setting (tracked)
  setOverride(override): void;          // remembered on this device, for every app on the gateway
  pulse(): void;                        // count the next moments as animating, so they are measured
}
```

Without a controller it is the page's profile, which the entry module
started with `applyDeviceProfile(document.documentElement)` before
`render()`. The tier and its attributes on `<html>`, the Effects setting and
the tier CSS: bli-app:ui → `references/performance.md`.

---

## Long lists

```ts
createProgressive(items: Accessor<readonly T[]>, { slice, later? }): Accessor<readonly T[]>
// the first `slice` items at once, one more slice per later task: no task mounts more than a slice

createVirtualizer({ count, focused?, getScrollElement, estimateSize, overscan?, … })   // from ./virtual
// → { items(), totalSize(), scrollToIndex, scrollToOffset, measureElement, instance }
```

`createVirtualizer` takes `@tanstack/virtual-core`'s options (`count` and
`focused` may be accessors). `focused` — the row that holds the focus — is
always rendered, and rendered **last** in `items()`: on Chrome 68 a focused
element that moves among its siblings loses the focus. To move the focus:
set the focused index, `flush()`, `scrollToIndex(i, { align: 'auto' })`,
then `focus({ preventScroll: true })`. Navigate by index, never by DOM
order; a roving `tabindex` and `aria-posinset`/`aria-setsize` on each row.
The recipe: bli-app:ui → `references/performance.md`.
