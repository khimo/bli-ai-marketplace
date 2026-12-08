---
name: testing
description: Testing a BLI panel on Solid with createMockBli, mount and vitest/jsdom — and the traps that make a green suite lie. Use when writing tests for a panel, when a test passes but the app is broken, when a test cannot be made to fail, when a Solid write is not on screen yet in a test, or when something behaves differently in jsdom than in a browser (pointer events, localStorage, CSS, matchMedia, animations, layout for a virtualized list).
---

# Testing a panel

**Only the socket is a double.** `createMockBli()` replaces the transport and
nothing else — the publishing index, the live state, the optimistic engine,
the command encoding and the primitives are all the code that ships. So what
a test asserts is what the gateway would actually receive.

Mocking at the module boundary instead tests the mock.

```tsx
import { createMockBli, mount, cleanup, settle } from '@khimo/bli-app/mock';

afterEach(cleanup);

const mock = createMockBli({ publishing: DOCUMENT, initialState: INITIAL });  // the test holds the gateway
mount(() => (
  <SettingsProvider>
    <mock.Provider>
      <Panel />          {/* the REAL panel */}
    </mock.Provider>
  </SettingsProvider>
));
await screen.findByText('Demo House');   // the document is in
await settle();                          // the seeded state is drawn
```

The template's `test/harness.tsx` wraps this as `mountMock(() => <Panel />)`
over the demo house, and re-exports a `fireEvent` that flushes after each
dispatch (§7).

The mock's full surface: `references/mock-api.md`.
Every jsdom difference that has cost time: `references/jsdom-traps.md`.

---

## 1. Assert against the wire

```ts
mock.assertCommand(ADDRESS, 'SET_VOLUME', { VOLUME: '40' });
mock.assertCommand(HALL, 'Link to source by id', { sourceUniqueId: 'spotify:living@bo' });
```

That is the contract. Asserting that a signal changed proves the component
talks to itself.

For anything with a dialect, assert **both** families in the same file — a test
that only covers `RENDERER` will not notice that the NetworkLink path sends
nothing at all.

---

## 2. Confirm the test fails first, and for the right reason

Non-negotiable, and it catches a specific class of useless test. A worked
example from a real session:

> A test drove a two-step volume drag and passed. Reverting *half* the fix kept
> it passing — because with an optimistic overlay the two arithmetic paths
> coincide. Only reverting the other half made it fail. The test was
> **retargeted at the product with no overlay**, where the two paths genuinely
> differ, and only then was it a regression guard.

If a test cannot be made to fail by breaking the thing it names, it is not
testing that thing.

---

## 3. Scope every query

The panel is still mounted behind an open modal. Un-scoped,
`getByRole('button', { name: 'Play' })` finds the transport button of a stopped
tile *behind* the dialog — and the test then asserts against a click that never
reached the screen under test.

```ts
const dialog = within(screen.getByRole('dialog'));
fireEvent.click(await dialog.findByRole('button', { name: 'Play' }));
```

Give tiles `aria-label`s that disambiguate roles (`"Beolab in Living"` vs
`"Beolab experience"`), and the tests get easier as a side effect of the panel
getting more accessible.

---

## 4. Test the layer that has no DOM

The rules that decide whether two speakers are playing together, which id joins
an experience, what a source is called — all pure functions over
`(publishing, state)`. Test them with no DOM, no socket and no gateway, and
name each case for the situation it exists for:

```ts
it('needs BOTH a play state and a source to count as playing', () => { … });
it('never puts a HIP address on a tile', () => { … });
it('joins with the source id the leader reports, unchanged, and never composes one', () => { … });
```

A comment that says *which observation on real hardware* produced the rule is
worth more than the assertion.

---

## 4a. Tests that pass alone and fail together

- **A page-wide store leaks between tests.** Anything a module keeps for the
  whole page — a store of placeholders, a log, a cache — carries one test's
  entries into the next. Give it a reset and call it in `beforeEach`.
- **Arm before you act.** A test that armed a query's answer after the first
  read, then clicked a row before the read answered, passed alone and failed
  in the full suite. Arm the answers first, then wait for the row
  (`findBy…`), then press.
- **A new branch leaves the old path exactly as it was.** Routing every
  press through a new promise step "in case" it is needed delayed the send
  and its notice by a tick on the path that needed nothing, and four tests
  caught it. Send at once when there is nothing to wait for.
- **When the interaction changes, rewrite the helper first.** A drag helper
  still sending `clientX` after the fader turned vertical failed every drag
  test, for a reason none of them named.
- **A native `dispatchEvent` with no `flush()` after it** does not draw the
  state it causes: a Solid write is drawn at the next flush, which a browser
  runs after every event and a test does not (the template's `fireEvent`
  flushes; a bare `dispatchEvent` or a timer callback does not). And jsdom
  lays nothing out, so a row sized by measurement falls back to its default
  — assert the rule (order, the count of the rest), not a number that
  depends on the screen.

---

## 5. Test against a real document

Keep a captured `blgwpservices.json` and run the model tests against it. It is
the only way to know that real gateways publish **no `specs` table** and that
NetworkLink products publish **no `multiroomId` in configuration** — a
synthetic document written from the spec quietly disagrees with both, and every
test passes.

Pair it with a synthetic house for the UI tests, built deliberately mixed: two
areas, both dialects, a product group, one offline product. See
`bli-app:running`.

---

### Content and multiroom: the cases a mixed house must carry

The houses that hide these bugs are uniform ones: every product `beoLink`,
every provider one the SDK already knows, every page answered. Build the
test document so it carries what a real house can publish, using standard
fields only, and assert on the wire and on what the screen says:

- **Two multiroom type families.** Give one product
  `configuration.multiroomTypes` that the others do not share, for example
  `X:1` beside `beoLink`. Assert that it is not listed as a join or
  bring-in target, and that no `LINK` or `EXPAND` to it is ever sent. A
  product that publishes no `multiroomTypes` counts as `beoLink`; one that
  publishes an empty list links with nothing.
- **A provider outside the SDK's list.** Add one to `contentProviderTypes`
  on a product that declares `ADD_ITEM`. "Add to queue" must be offered for
  it, and "Play" must send `ADD_ITEM` with `PLAY_NOW`. The same provider on
  a product without `ADD_ITEM` is tuned with `SET_CONTENT_ID`, and gets no
  "Add to queue".
- **Each page status.** Answer the query with `result: 'unsupported'`,
  `'error'`, and `'unauthorized'`, and an empty page. Assert four different
  messages, not "Nothing found" four times.
- **An add that queues nothing.** Move the queue's version without the
  queue growing. The screen must never say "Added", and draws no failure
  label either: the control returns to rest and one `[bli]` console line
  says nothing was queued (spy on `console.warn`).
- **A leader.** A product whose experience key is its own JID must have no
  "leave" offered when it can only leave with Standby.

`/bli-app:verify` repeats the first case in the browser by itself (its
`multiroom` step). The others belong in the unit suite, or in a
`verify/*.check.mjs` the app can find its own controls for.

## 6. Two whole classes of bug that pass a green suite

- **Packaging.** A `.tsx` module imported as `./x.jsx` type-checks and emits
  verbatim, so the built package could not import itself while everything
  passed. Import the built `dist` when you change anything about exports.
- **Plumbing.** A dev bridge corrupted chunked responses: small payloads
  passed, large ones silently did not. Test with a payload big enough to
  chunk.

And a third, specific to panels: **CSS is not applied in jsdom**, so every
assertion about a tile can pass while the tile draws its three lines on one
overflowing row. Inject the stylesheet and read `getComputedStyle` — see
`references/jsdom-traps.md`.

---

## 7. Wiring

- The panel gets its **own** `vitest.config.ts`, compiled exactly as the dev
  server compiles it:

  ```ts
  import { defineConfig } from 'vitest/config';
  import { bliSolid } from '@khimo/bli-app/vite';

  export default defineConfig({
    plugins: [bliSolid()],                                   // Solid's compiler, as in vite.config.ts
    resolve: { conditions: ['development', 'browser'] },     // the client build, diagnostics on
    test: {
      environment: 'jsdom',
      globals: false,
      setupFiles: ['test/diagnostics.ts'],                   // a Solid diagnostic fails its test
      // One Solid, resolved with the conditions above (the SDK's dist imports it too).
      server: { deps: { inline: [/solid-js/, /@solidjs\//, /@khimo\//] } },
    },
  });
  ```

  Without the `browser` condition Solid resolves its server build and nothing
  renders; without `development` its diagnostics are off; without the
  `inline` list the SDK and the test load two copies of Solid, and a read in
  one is never tracked by the other.
- **`test/diagnostics.ts` fails a test that makes Solid print a development
  diagnostic** (`[STRICT_READ_UNTRACKED]`, a value read once that never
  updates; `[REACTIVE_WRITE_IN_OWNED_SCOPE]`, a write where none belongs).
  They print to the console and nothing else notices. Keep it.
- **A write is drawn at the next flush.** The SDK's mock draws every push
  (`pushState`, `pushEvent`, `setPublishing` …) before it returns; a command's
  promise settles later: `await settle()`, or `findBy*` / `waitFor` (the
  mock's `waitFor` flushes between tries). After a Testing Library
  `fireEvent` from `@testing-library/dom`, call `flush()` (from `solid-js`)
  before asserting — or use the template's `fireEvent`, which does.
- **A text field listens to `input`**: `fireEvent.input(field, { target: {
  value: 'billie' } })`, never `fireEvent.change`.
- **No `rerender`.** A component runs once; to change a prop, the test owns
  a signal: `const [p, setP] = createSignal(1); mount(() => <X p={p()} />);
  setP(2); flush();`. To unmount mid-test, mount under `<Show when={on()}>`
  and turn it off.
- **No render count.** To prove a tile re-runs only for its own field, count
  the binding's own runs: `{(runs++, level())}` in JSX.
- **No double mount**: Solid mounts once, so a React test's double mount has
  no counterpart. Keep the test's intent, drop the double mount.
- **A virtualized list needs a viewport.** jsdom lays nothing out, so
  `@tanstack/virtual-core` sees a 0×0 scroll box and renders no row. Give
  every element one for the test:

  ```ts
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(400);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(600);
  });
  afterEach(() => vi.restoreAllMocks());
  ```
- **List that config in the root's vitest workspace (its `projects`)** when
  the app lives in a workspace. A project that is not listed is a project whose tests nothing
  runs, and it will sit green and unexecuted for months.
- Explicit imports from `vitest`.
- **Build before test** — see `bli-app:sdk` → `references/packaging.md`.

## 8. Then the browser: `/bli-app:verify`

Unit tests run in jsdom: no layout, no CSP, no real sign-in, not the browser
that ships. `/bli-app:verify` closes that gap: the built app, served under
`/apps/<id>/` with the gateway's policy, against bli-mockup, in Playwright's
Chromium for `touch`/`pointer` and in Chrome 68 for `remote`. It signs in,
presses every control (a command that matches nothing fails), restarts, signs
out, and accepts the terms.

**Requirements become checks.** For each thing the app's author asked for,
write `verify/<name>.check.mjs` (`/bli-app:verify` §1). "Done" means those ran
green in a browser, not that the unit suite passed. A requirement no browser
can check is reported as not verified, by name.

**A check never assumes the mockup's state.** The verifier's own pass presses
every control before the checks run, so "product B is unlinked" or "the
volume is 34" is already false when a check starts. Read the state the check
starts from (which cards are where, the levels shown) and work from either.
Not every change can be undone in one session either: an older bli-mockup
did not echo a NetworkLink product's `Standby` (how it leaves an
experience), so nothing could be unlinked again. Write the check so it
holds either way.

**To prove the app follows state it did not command**, a check changes it
from the gateway's side: `pushState('Main/Living/DIMMER/Lamp', { LEVEL: 40 })`
(bli-mockup sends it as state to every connection subscribed with `f`), then
looks for it on screen. A HIP connection the check opens itself and only
sends commands on gets the answer and no state, so it proves nothing about
what the app shows.

**To prove the app survives a gateway restart** — routine on a real gateway,
and the one thing an unattended panel must come back from — a check calls
bli-mockup's `restart()` with the app open, then pushes a state and looks for
it on screen: the link really is back, not just the picture.

**Multiroom across type families is checked for you.** When the house has
two or more multiroom products, verify serves it again with one of them in
another multiroom type family and presses every control once. bli-mockup
drops a link between products that share no type, as the gateway refuses
it, and each drop fails the step. bli-mockup also accepts an `ADD_ITEM`
`PROVIDER_TYPE` that the product publishes.

**Performance is reported, not judged.** The run ends with a `REPORT`
line: the startup, the DOM size and the frames of a scroll at each viewport,
at `data-tier` high and low, and the bundle against a provisional budget. It
never fails a run; quote its numbers and say the real TV is the authority
(CPU throttling does not slow the GPU). The rules behind it are in
`bli-app:ui` → `references/performance.md`.

**A test of the device profile runs in jsdom too.** `createDeviceProfile()` and
`applyDeviceProfile()` never throw without `matchMedia` or storage: the
templates' tests click the Effects setting and read `data-effects` and
`data-tier` on `<html>`.

A verifier run takes about eight minutes. Run it in the background with no
time limit; never wrap it in `timeout`.
