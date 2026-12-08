# From `@fna/bli-custom-app-react` to `@khimo/bli-app`

What every piece of a React custom app becomes in a Solid 2.0 one. Both
editions share the framework-free engine (the HIP client, the publishing
document, the façades, the content protocol, the device profile): everything
it exports is exported unchanged by both SDKs and by each one's `./core`.
What changes is only the layer a component touches.

The Solid edition matches React's **capabilities**, not its shapes. Nothing of
React's world is carried over: no hook-shaped wrappers, no aliases, no
compatibility names. Write it the way a Solid 2.0 author writes it today.

Contents:

1. The shape rule
2. The SDK, name by name
3. React itself, idiom by idiom
4. Tests
5. Traps met in real ports
6. Parity: what "the same" means
7. Device adaptation: the checklist

## 1. The shape rule

A Solid component **runs once**. What its body reads, it reads once; only what
JSX, a memo or an effect reads is tracked and redrawn. Every rule below
follows from that.

- **`use*` is only a context lookup**: `useBli()`, `useSession()`,
  `useMockBli()`. Every reactive primitive is `create*`, owned by the
  caller's owner and disposed with it.
- **A single moving value is an `Accessor`**, called where it is read:
  `field().value`, never `const v = field()` at the top of a component.
- **A thing with several live parts is an object of tracked getters**, as a
  store is: `renderer.volume`, `queue.items`, `auth.isSignedIn`. Read them in
  JSX, a memo, or an effect's compute.
- **Never destructure props or a live part.** `function Row({ name })`,
  `const { name } = props` and `const { state } = createConnection()` copy
  the value once and it never changes again. Read `props.name` where it is
  drawn. Methods and stable parts may be destructured (`const { send } =
  createResourceCommand(a)`); a façade's methods need the façade, so keep the
  object (`dimmer.setLevel(40)`).
- **No early returns.** `if (!resource) return null` decides once, at mount.
  Use `<Show when={…} fallback={…}>`, `<Switch>`/`<Match>`.
- **Lists are `<For>`**, never `.map` in JSX. The callback's shape follows the
  keying mode:
  - default (keyed by identity): `(item, index)`, `item` the raw value,
    `index()` an accessor;
  - `keyed={false}`: `(item, index)`, `item()` an accessor, `index` a number;
  - `keyed={(item) => key}`: both accessors.
- **`<Show when={x}>{(v) => …}</Show>`** hands `v` as an accessor (`v()`);
  `<Show keyed>` hands the value and re-creates the children when it changes
  (what React's `key` remount did).
- **Asynchronous reads are async memos** under `<Loading fallback={…}>`, their
  failures under `<Errored fallback={(err, reset) => …}>`. There is no
  `isLoading`/`error` pair to branch on. A re-read keeps the old value on
  screen; `isPending(() => x())` says one is out; `refresh(x)` asks again.
  Scope `<Loading>` around the slot that waits, never around the app's frame.
- **`class`**, never `className`. It takes a string, an array
  (`class={['row', props.class]}`) or an object (`class={{ 'is-on': on() }}`).
- **Attributes are lowercase**, as HTML spells them: `tabindex`, `for`,
  `readonly`, `autofocus`, `aria-*`, `data-*`. Event handlers keep the
  `onClick`/`onInput`/`onFocusIn` spelling. A `style` object takes CSS
  property names (`'background-image'`, `'--level'`) and values with units
  (`` `${px}px` ``).
- **Splitting props is `omit` / `merge`** from `solid-js`:
  `const rest = omit(props, 'class')`, `const p = merge({ size: 'm' }, props)`.
  Both keep every prop live.
- **Refs are elements, not objects.** `let box: HTMLDivElement | undefined;
  <div ref={box}>` or `ref={(el) => { box = el; }}`. A React "latest value"
  ref is a plain variable.
- **Effects are split**: `createEffect(compute, apply)`. `compute` reads what
  is tracked and returns a value; `apply` receives it, does the DOM or I/O
  work, and may return a cleanup that runs before the next apply and when
  the owner goes. An effect that only synced one state into another becomes
  a `createMemo` (or `createSignal(fn)` when it must also be writable).
- **After the first paint is `onSettled(() => { …; return cleanup; })`**,
  never a mount hook. Focus, measurement, listeners on `document`: there or in
  an effect's `apply`.
- **A write is drawn at the next flush.** `flush()` from `solid-js` draws it
  now: needed before you scroll to or focus something a write just rendered.
- **Every address can change.** Primitives take `ResourceAddress |
  Accessor<ResourceAddress>`. Pass `() => props.address` and the primitive
  follows a new address, compared by value. React re-ran a hook with the new
  address; a Solid component does not re-run.
- **No listener APIs.** A component reads what it needs and exactly that
  binding re-runs. A command's settlement is read
  (`createResourceCommand(a).settled`, `useBli().live.lastSettlement(a)`),
  not subscribed to.
- **The entry module has no JSX** (`src/entry.ts`): the SDK's polyfills
  first, then `applyDeviceProfile(document.documentElement)`, then `start()`,
  imported from `main.tsx`, which calls `render()` from `@solidjs/web`.

`/bli-app:audit` asks about destructured props
(`solid-destructured-props`) and early returns (`solid-early-return`), and
flags a live getter destructured off an SDK primitive
(`solid-destructured-hook`).

## 2. The SDK, name by name

### `@fna/bli-custom-app-react` → `@khimo/bli-app`

| React | Solid | What changes |
|---|---|---|
| `BliProvider`, `BliProviderProps` | `BliProvider`, `BliProviderProps` | The same props. `delivery`: `'frame'` (default), `'sync'`, `'leading'` or a `DeliveryScheduler`. |
| `useBli()` → `BliContextValue` | `useBli()` → `BliSession` | `index` is the live document, each read tracked (per resource where it can be). `commands` replaces `runner`, `live` replaces `store`. `isLoadingIndex()`, `indexError()`, `indexVersion()` and `connection()` are accessors; `refreshIndex()` asks again. |
| `useBliConnection()` | `createConnection()` | Getters `state`, `failure`, `lastError`; `retry()`. |
| `INDEX_WAIT_MS` | `INDEX_WAIT_MS` | |
| `usePublishing()` | `useBli()` | `index`, `isLoadingIndex()`, `indexError()`, `refreshIndex()`. |
| `useAreas()`, `useZones(area)`, `useZone(z)` | `useBli().index` | `index.areas`, `index.zonesOf(area)`, `index.zone(z)`: already tracked reads. |
| `useResourceDefinition(a)` | `useBli().index.resource(a)` | Tracked per resource. |
| `useResource(a)` | `index.resource(a)`, `index.commandsOf(a)`, `index.statesOf(a)`, `createResourceState(a)` | No single bundle: read the parts you draw. |
| `useResourceState(a)` | `createResourceState(a)` | Getters. `isPending` and `pending` track the commands only, `fields.X` that field only, `isStale` every field. |
| `useResourceField(a, f)` | `createResourceField(a, f)` → `Accessor<FieldValue>` | |
| `useResourceComputed(a)` | `createComputedState(a)` → `Accessor<ComputedState>` | |
| `useResourceCommand(a)` | `createResourceCommand(a)` | `send`; getters `isPending`, `pending`, `settled` (this primitive's own commands only) and `lastError`. |
| `useTypedResource(a)` | `createTypedResource(a)` | The engine's façade for the type. With an accessor address, one object that follows it. |
| `useDimmer`, `useShade`, `useButton`, `useGpio`, `useAlarm`, `useCamera`, `useMacro`, `useRenderer` | `createDimmer`, `createShade`, `createButton`, `createGpio`, `createAlarm`, `createCamera`, `createMacro`, `createRenderer` | The engine's façades; every getter a tracked read. |
| `useThermostat` | `createThermostat1SP` | Named for its class. |
| `useThermostat2SP` | `createThermostat2SP` | |
| `useDataQuery(a, q, p, { enabled })`, `QueryState` | `createDataQuery(a, q, p)` → async `Accessor<T>` | Pending under `<Loading>` until the link is up and the gateway has answered; a refusal goes to `<Errored>`. A question the lost link took down is asked again once it is back; an answer already in stays shown when the link fails for good. A new argument is a transition (`isPending(() => answer())`). No `enabled`: mount it under `<Show>` when it should ask. `refresh(answer)` asks again. |
| `useParameterOptions(a, p)` | `createParameterOptions(a, p)` → `Accessor<ResolvedOption[]>` | Synchronous from the descriptor or the document; async only when a query must answer, with `createDataQuery`'s link rules. React's "the error goes when the link comes back" is the fallback reading `isPending(() => options())`. |
| `useContentProvider(a)` | `createContentProvider(a)` | Getters for what the product can do. `browseTabs` is THE list of tabs to draw (`providerType`, `label`, `host`, `standalone`, `canSearch`, `canBrowse`); never build tabs from `contentProviderTypes`. `canSearchProvider(p)`, `canBrowseProvider(p)`, `providerAddress(p)` are tracked reads. |
| `useRadio(a)` | `createRadio(a)` | |
| `usePlayContent(a)` | `createContentPlayer(a)` | `play`, `playAndConfirm`, `enqueue`, `canQueue`, `canQueueProvider`. |
| `useContentBrowse(a, q, o)`, `ContentBrowseQuery` | `createContentBrowse(a, () => q, o)`, `ContentBrowseQuery` | One async read over the query and the offset. `items` (and `pages`, `total`, `status`, `hasMore`) is pending under `<Loading>` until the first page; a first page that fails goes to `<Errored>` (`contentFailureOf(error)` types it). `loadMore()`/`refresh()` keep the rows while the next page comes; a later page that fails keeps them, with `status` `'failed'` and a typed `failure`. A new query (compared by value) starts from page one as a transition: the last results stay until its first page lands, or `<Loading on={…}>` shows the fallback. |
| `usePlaybackLeader(a)` | `createPlaybackLeader(a)` | Getters `following`, `leader`. |
| `usePlayqueue(a)` | `createPlayqueue(a)` | An async read: `items` and `total` pending under `<Loading>` until the first list (a cached one draws at once); a first read that fails goes to `<Errored>`; a re-read keeps the list (`isPending(() => queue.items)`), one that fails keeps it with the error in `failure`. The address may change (the queue follows the leader). |
| `useExperiences()` | `createExperiences()` → `Accessor<Experience[]>` | |
| `useMultiroom()` | `createMultiroom()` | Plans and actions, unchanged in meaning. |
| `useProductGroups()` | `createProductGroups()` → `Accessor<ProductGroups>` | |
| `useFollowerStatus(a)`, `FollowerStatus` | `createFollowerStatus(a)`, `FollowerStatus` | |
| `useEditing()` | `createEditing()` | `canEdit` is a tracked read. |
| `useDeviceProfile()` | `createDeviceProfile()` | Getters `profile` (tier, motion, supports, capability) and `override`; `setOverride(…)`, `pulse()`. Over the page's controller, the one `applyDeviceProfile` started: no second frame watcher, the same stored record, so a device measured by the React app keeps its tier in the Solid one. |
| — | `createIndexWait({ slowAfterMs })`, `createSlowAfter(key, ms)`, `SLOW_AFTER_MS` | Solid only: the first document as a wait (`pending`, `failed`, `slow`, `retry()`), for a panel's own "reading the house" screen. |
| — | `createProgressive(items, { slice })` | Solid only: mounts a long list a slice per task, because Solid has no time slicing. |
| `@tanstack/react-virtual`'s `useVirtualizer` (an app dependency) | `createVirtualizer({ count, focused, … })` from `@khimo/bli-app/virtual`, over `@tanstack/virtual-core` (an app dependency) | Same core, same options (`estimateSize`, `overscan`, `measureElement`, `rangeExtractor`). `items()` and `totalSize()` are accessors. The focused row is rendered **last**, never sorted in (§5). |
| everything in `./core` | the same, re-exported from the engine | Unchanged. |

### `./auth`

| React | Solid | What changes |
|---|---|---|
| `BliApp`, `BliAppProps` | `BliApp`, `BliAppProps` | The same props. `fallback` is held from the session check until the panel opens, mounted once. Solid adds `slowAfterMs`. |
| `useSession()`, `BliSession` | `useSession()`, `BliAppSession` | Context lookup: `auth`, `terms`, `api`, plus `startup` (`BliStartup`: the phase, whether it is slow, `retry()`, `signIn()`). |
| `useBliAuth(opts)` | `createBliAuth(opts)`, `BliAuthOptions` | Getters; `retryCheck()` and `skipCheck()` are Solid only. |
| `useServiceAgreement(api)` | `createServiceAgreement(api)` | |
| `BliLoginForm`, `BliLoginModal`, `BliServiceAgreementDialog` and their props | the same | Same markup, labels and classes: the app's CSS keeps working. |
| `ButtonNotPressedError`, `RegistrationInProgressError`, `startSessionCheck` | the same | |
| — | `BliStartupNotice`, `DEFAULT_STARTUP_TEXTS` | Solid only: `BliApp`'s default `fallback`, unstyled, its texts replaceable. |

### `./mock`, `./mockup`, `./vite`

| React | Solid |
|---|---|
| `<MockBliProvider publishing initialState>` and a probe calling `useMockBli()` | `const mock = createMockBli({ publishing, initialState }); mount(() => <mock.Provider>…</mock.Provider>)`. The test holds `mock`; `useMockBli()` finds it from inside (a demo page's controls). |
| `pushState`, `pushEvent`, `pushResponse`, `receive`, `getCommands`, `clearCommands`, `assertCommand`, `deferNextCommand`, `answerQuery`, `refuseQuery`, `getQueries`, `getQueryCalls`, `disconnect`, `setPublishing` | The same methods on `mock`. Every push and every document change is drawn before it returns. |
| `radioEnvelope`, `parseMessage`, `RecordedCommand`, `DeferredCommand`, `RecordedQuery` | the same |
| `render`, `act`, `waitFor` from `@testing-library/react` | `mount`, `cleanup`, `settle`, `waitFor` from `@khimo/bli-app/mock`; queries and `fireEvent` from `@testing-library/dom` |
| `./mockup`: `bliMockup(…)` | the same, from `@khimo/bli-app/mockup` |
| `@vitejs/plugin-react` in `vite.config.ts` | `bliSolid()` from `@khimo/bli-app/vite` (Solid's compiler; Solid's development build while serving; no hot reload: a change reloads the page) |

### The templates' own helpers

The React template's helpers have Solid counterparts of the same job, in the
Solid template:

| React template | Solid template |
|---|---|
| `usePressFeedback()` | `createPressFeedback(active?)` |
| `useWhatsNew()` | `createWhatsNew()` |
| `useRemoteNavigation()`, `useKeepAwake()`, `useTick(ms)` (TV) | `createRemoteNavigation()`, `createKeepAwake()`, `createTick(ms)` |
| `useDivergingFollowers()` | `createDivergingFollowers()` |
| `EffectsSetting` over `useDeviceProfile` | `EffectsSetting` over `createDeviceProfile` (same markup, labels, `data-nav`) |
| `deviceGroupRows`, `createUsage`, `hints.ts`, `whatsNew.ts` | the same files, framework-free, byte for byte |

## 3. React itself, idiom by idiom

| React | Solid 2.0 |
|---|---|
| `useState(x)` | `createSignal(x)`; a value derived from others and also writable: `createSignal(() => …)` |
| `useMemo(f, deps)` | `createMemo(f)`: dependencies are what it reads |
| `useCallback(f)` | a plain function: the component runs once |
| `useEffect(f, deps)` that syncs state | a `createMemo` (a derivation, not an effect) |
| `useEffect(f, deps)` that touches the DOM or the outside | `createEffect(() => read(), (value) => { work(value); return cleanup; })` |
| `useEffect(f, [])` (mount) | `onSettled(() => { …; return cleanup; })` |
| `useLayoutEffect` | `createRenderEffect(compute, apply)` |
| `useRef` for an element | `let el: HTMLElement \| undefined; <div ref={el}>` |
| `useRef` for a latest value | a plain variable |
| `useSyncExternalStore` / a module store shared by screens | a module-level signal or store (`createSignal`, `createStore`) |
| `useDeferredValue`, `startTransition` | async memos are transitions already: the old value stays while the new one is pending; `isPending(() => x())` |
| `useContext(Ctx)`, `<Ctx.Provider value>` | `useContext(Ctx)`, `<Ctx value={…}>` |
| `memo(Component)` | nothing: a component runs once, only its bindings re-run |
| `key={id}` to remount | `<Show keyed when={id()}>` or a `<For>` keyed by it |
| `{list.map((x) => <Row …/>)}` | `<For each={list()}>{(x) => <Row …/>}</For>` |
| `{cond && <X/>}`, `cond ? <A/> : <B/>`, `if (…) return null` | `<Show when={cond()} fallback={<B/>}><A/></Show>`, `<Switch>`/`<Match>` |
| `<Suspense>`, an `isLoading` branch | `<Loading fallback={…}>` around the slot |
| an error boundary, an `error` branch | `<Errored fallback={(err, reset) => …}>` |
| `createPortal(el, target)` | `<Portal mount={target}>` from `@solidjs/web` |
| `React.lazy` | `lazy` from `solid-js` |
| `className`, `htmlFor`, `tabIndex` | `class`, `for`, `tabindex` |
| `style={{ backgroundImage, width: 40 }}` | `style={{ 'background-image': …, width: '40px' }}` |
| `onChange` on a text field | `onInput` |
| `{...rest}` after a destructuring | `omit(props, 'a', 'b')`, defaults with `merge(defaults, props)` |
| `createRoot(el).render(<StrictMode><App/></StrictMode>)` in `main.tsx` | `render(() => <App />, el)` inside an exported `start(el)` in `main.tsx`, called from `src/entry.ts`; there is no StrictMode |

## 4. Tests

| React | Solid |
|---|---|
| `render(<MockBliProvider …><X/></MockBliProvider>)` | `const mock = createMockBli({ publishing, initialState }); mount(() => <mock.Provider><X /></mock.Provider>)` (the template's `mountMock` does both) |
| `await act(async () => {})` | `await settle()` |
| `rerender(<X p={2} />)` | a signal the test owns: `const [p, setP] = createSignal(1); mount(() => <X p={p()} />); setP(2); flush()` |
| `fireEvent.change` on a text field | `fireEvent.input` |
| `fireEvent.click(…)` then an assertion | the template's `fireEvent` flushes after each dispatch; with `@testing-library/dom`'s own, `flush()` after it |
| a render count (`Profiler`) | a count of the binding's own runs (`{(n++, value())}` in JSX) |
| StrictMode double mounts | none: keep each test's intent, drop the double mount (an unmount and a fresh mount where the test was about cleanup) |
| `vi.useFakeTimers()` around a hook | unchanged; `flush()` after advancing so the write is drawn |

The template's `vitest.config.ts` runs Solid's development build (the
`development` and `browser` conditions), compiles JSX with `bliSolid()`, and
inlines `solid-js`, `@solidjs/*` and `@khimo/*` so one Solid is resolved. Its
`test/diagnostics.ts` fails any test that makes Solid print a development
diagnostic (`STRICT_READ_UNTRACKED` is a value read once that never updates):
keep it, and fix what it reports rather than silencing it. A virtualized list
in jsdom needs a size: stub `Element.prototype.clientHeight` /
`clientWidth` in that test, or `@tanstack/virtual-core` renders no rows.

A test that passes against React's shapes and fails against Solid's is the
test asserting a shape; one that asserts what the user sees ports unchanged
but for the mount. Never weaken a test to pass: no fewer cases, no `.skip`.

## 5. Traps met in real ports

- **Polyfills in the entry, never at the top of `main.tsx`.** Solid's
  compiler hoists its `@solidjs/web` imports above a `.tsx` module's own, and
  Solid's development build reads `globalThis` as it loads, which Chrome 68
  lacks. So `src/entry.ts`, with no JSX, imports
  `@khimo/bli-app/polyfills` first. A TV app's own shims for its
  libraries go right after them (`src/tv/legacy.ts`, which starts empty: the
  SDK's polyfills already cover `globalThis`, `queueMicrotask`,
  `Array.prototype.flat` and `Promise.allSettled`).
- **`main.tsx` must not render as it is imported.** Imports run before the
  importer's body, so a module that renders at its top level renders before
  the entry applies the device profile, and the first paint flashes. It
  exports `start()`; the entry calls it after `applyDeviceProfile`.
- **The focused row of a virtual list is rendered last.** On Chrome 68 a
  keyed `<For>` that moves a focused element among its siblings blurs it.
  `createVirtualizer`'s `focused` keeps the focused row mounted even when
  scrolled away, and last in the range. To move the focus: set the focused
  index, `flush()`, `scrollToIndex(i)`, then `focus({ preventScroll: true })`.
  In that order the row moves before it holds the focus. DOM order is then
  not visual order: move by index or by where rows are drawn, never by DOM
  order; one tab stop (roving `tabindex`); each row its `aria-posinset` and
  `aria-setsize`. React's recipe sorted the focused index into the range;
  do not port that.
- **Below 100 rows, keep a list index-stable** (a row never moves), so a
  focused one never blurs; from about 100 rows, virtualize.
- **A list mounted whole is one long task.** Solid has no time slicing: a
  few hundred tiles on Chrome 68 are most of a second with nothing else
  running. `createProgressive(items, { slice })` mounts them a slice per task.
- **Text fields are `onInput`.** `onChange` fires on blur in the DOM, not on
  each key as React's did; a search box ported as `onChange` searches late.
- **A React `className` overwrote classes added from script**; Solid's
  `class` binding does not. Press feedback (`is-pressed`) can then last a
  whole drag, as intended: a visible difference, recorded, not a bug.
- **Async browse and queue reads replace `isLoading`/`error`.** A port that
  wraps them in its own loading flags draws a blank or a stale "nothing
  found"; put the rows under `<Loading>`/`<Errored>` and draw each page
  status (`unsupported`, `failed`, `empty`, `needsReauth`) as itself.
- **`<Loading>` around the whole screen** replaces the screen with the
  fallback on every refetch. Wrap the slot that waits.
- **A read outside the tracking scope never updates**, and Solid's
  development build says so (`STRICT_READ_UNTRACKED`). A value computed in
  the component body (`const label = renderer.name`) is the usual cause: make
  it a function (`const label = () => renderer.name`) or a memo.
- **A command's outcome is read, not listened to.** Code that listened for a
  settlement reads `createResourceCommand(a).settled` or
  `useBli().live.lastSettlement(a)` in an effect's compute.
- **Address props must stay accessors.** `createDimmer(props.address)` reads
  it once; `createDimmer(() => props.address)` follows it.
- **The startup notice.** `BliApp`'s `fallback` stays up from the session
  check until the panel opens, through the first document. A fallback that
  says "Checking your session…" says it for the whole wait; read
  `useSession().startup` (or `auth.isSignedIn`) to say which wait it is.
- **No hot reload.** The dev server reloads the page on a change.
- **Node 22.12 or newer.** Solid's compiler is a native binding and its Vite
  tooling needs it; the React app's Node 20.11 is not enough.

## 6. Parity: what "the same" means

Compare **behaviour**, never shapes. A Solid port with no hook in it is not a
divergence; a control that no longer shows it is in flight is.

- **The same**: every screen, control, label, text and translation; what each
  press sends; what is drawn optimistically and when it is settled; the
  published hints followed (Confirm asks first, Compact, On … view); press
  feedback on every action control; sign-out; the installable manifest and
  icons; focus and remote travel on a TV; every viewport.
- **Device adaptation is behaviour**, so it is compared too: the tier on
  `<html>` before the first paint, the Effects setting, what each tier and
  reduced motion draw, skeletons instead of blanks, virtualized long lists,
  timers that stop while hidden (§7). A React app that lacked one of them
  gains it in the port, and the README says so.
- **Better is allowed, silently is not.** Where the port fixes the original
  (a stale `className` dropping a class, an invented group action replaced by
  the published global scenes), record it as a deliberate divergence, with
  why. A reviewer who only reads regressions reverts an unrecorded fix.
- **Dead code is not a gap.** A component nothing renders in the original is
  not compared.
- **Measured, not felt.** Performance claims come from
  `/bli-app:verify`'s performance step at `data-tier`
  high and low, on both apps; a difference inside the runs' spread is no
  difference.

## 7. Device adaptation: the checklist

Every row must hold in the port, whatever the React app did.

- [ ] `src/entry.ts` (no JSX): polyfills, then
  `applyDeviceProfile(document.documentElement)`, then `start()`, which calls
  `render()`. Nothing renders before the profile is applied.
- [ ] The **Effects** setting (Auto / Full / Reduced) is in the app, over
  `createDeviceProfile()`, reachable by pointer and by remote.
- [ ] The **tier CSS** ("Rendering tiers" in the template's stylesheet, and
  the TV stylesheet's) is the template's, byte for byte: press feedback and
  the focus ring at every tier; the low tier drops blur, backdrop, ambient
  and infinite animations and glows, and a command in flight becomes a still
  badge, never nothing; `[data-motion="reduced"]` keeps opacity fades only.
- [ ] **Compositor-only motion**: rings and pulses on an `::after` with only
  opacity animated, a colour change as a cross-fade, transform and opacity
  only, `will-change` only on interaction states.
- [ ] **Skeletons, never blank**: `BliApp`'s `fallback`, and every
  `<Loading>` has a fallback sized as what will be there.
- [ ] **Long lists virtualized** from about 100 rows with
  `createVirtualizer`, the focused row rendered last; shorter lists
  index-stable.
- [ ] **Per-tile reads**: each tile reads its own fields (a façade getter or
  `createResourceField` in its JSX), so a state change redraws that binding
  only.
- [ ] **Timers stop while hidden** (`visibilitychange`), with one tick on
  return (`createTick` in the TV template).
- [ ] **Images** sized, `decoding="async"`, lazy where many, with an
  `onError` fallback.
- [ ] **Chrome 68** builds and runs for a TV app (`build.target: 'chrome68'`,
  `tv-verify` clean).
