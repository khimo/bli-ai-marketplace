# createMockBli

```tsx
import { createMockBli, useMockBli, mount, cleanup, settle, waitFor } from '@khimo/bli-app/mock';
import type { MockBli, MockBliOptions, MockBliValue } from '@khimo/bli-app/mock';
```

```tsx
const mock = createMockBli({
  publishing: DOCUMENT,                     // a PublishingDocument; default {}
  initialState: [{ address, params }, …],   // seeded a microtask after connect
});
mount(() => <mock.Provider><Panel /></mock.Provider>);
```

The test holds the handle: `mock` is the gateway side, and `mock.Provider`
puts a panel on it with the real HIP client, live state and primitives
(each line delivered at once, `delivery: 'sync'`). Each `createMockBli` is
a gateway of its own, so one test's state is never served to the next;
mount one Provider at a time.

A component inside the Provider finds the same handle with `useMockBli()`
— for a demo page's own controls (push a state, drop the link), never for a
test, which already holds it. Outside a Provider it throws Solid's
`ContextNotFoundError`.

`mount(() => …)` renders into a fresh element in the body, drawn at once;
`cleanup()` (in `afterEach`) disposes it and empties the body;
`settle()` runs every pending promise, then Solid's flush; `waitFor(check)`
retries like Testing Library's, flushing before each try.

**Every control below that changes what the panel sees — `pushState`,
`pushEvent`, `pushResponse`, `receive`, `disconnect`, `setPublishing` — draws
the change before it returns**, so the assertion can follow at once.

---

## Pushing, as the gateway would

```ts
mock.pushState(address, { VOLUME: '40', STATE: 'Play' });   // an `s` update
mock.pushEvent(address, 'LINK_RESULT', { SUCCESS: 'false', MESSAGE: '…' });
mock.pushResponse(address, { … });                          // an `r` query row
mock.receive('s global/Z/DIMMER/D/STATE_UPDATE?LEVEL=50');  // a raw line
mock.disconnect();                                          // the link drops; all state goes stale
mock.setPublishing(nextDocument);                           // swap the document mid-test
```

`disconnect()` is how you test the stale path — everything cached becomes
history, and every overlay is cancelled because a confirmation that can no
longer arrive must not keep a value pulsing.

## Reading what the panel sent

```ts
mock.getCommands();       // RecordedCommand[]: { address, command, params, raw }
mock.clearCommands();
mock.assertCommand(address, 'SET_VOLUME', { VOLUME: '40' });   // throws with a useful message
mock.getQueries();        // query names, in order
mock.getQueryCalls();     // RecordedQuery[]: { query, params }
```

`getQueries()` gives names only, which cannot tell a search for albums from a
search for tracks — the difference is entirely in the parameters. Use
`getQueryCalls()` when the parameters matter.

Command `params` come back as **strings**, because that is what went on the
wire: assert `{ VOLUME: '40' }`, not `40`.

## Answering data queries

Without an answer a query resolves **empty** — a real answer, not a hang. So a
panel that browses content renders, the list is always empty, and the test
always passes. Arm the answers:

```ts
mock.answerQuery('SEARCH_RADIO_STATIONS', STATIONS);
mock.answerQuery('LIST_RADIO_FAVORITES', FAVOURITES);

// A function receives the query's PARAMETERS — honour them, or "Nothing found"
// is unreachable and every search looks like a hit.
mock.answerQuery('SEARCH', (params) => {
  const term = (params['filter'] ?? '').toLowerCase();
  const page = CATALOGUE[params['type'] ?? 'track']!;
  const items = page.items.filter(i => `${i.name} ${i.artist ?? ''}`.toLowerCase().includes(term));
  return { providerType: params['providerType'], result: 'valid', total: items.length, items };
});
```

Use the envelopes the gateway really sends — they differ per query. See
`bli-app:renderers` → `references/content-routing.md`.

## Holding a command, to inspect the pending UI

```ts
const deferred = mock.deferNextCommand({ command: 'SET' });
fireEvent.click(button);
// …assert the optimistic value and the pending affordance here…
deferred.resolve();          // or resolve(0) — zero executions, i.e. a FAILURE
deferred.reject('ACC');      // 'CMD' | 'SYN' | 'ACC' | 'PRE' | 'LEN' | 'TOS' | 'UNK'
```

`resolve(0)` is worth a test of its own: `e OK c <msg> 0` means the pattern
matched nothing, and a panel that treats it as success shows a control that
does nothing and reports that it worked.

In Solid the click's writes are drawn at the next flush: with
`@testing-library/dom`'s own `fireEvent`, call `flush()` (from `solid-js`)
after the click before asserting the optimistic value (the template's
harness `fireEvent` does it for you), and `await settle()` after
`resolve()` / `reject()` before asserting what the answer drew.

---

## Refusing a data query

```ts
mock.refuseQuery('SEARCH');   // `e CMD`, as a driver that cannot answer it
```

The query then fails with `contentFailureOf(error).kind === 'refused'`: the
async read goes to its `<Errored>` boundary. A query the resource does not
declare is refused like that already, whatever answer is armed for its name.

---

## A shape that works

```tsx
import { afterEach, beforeEach, expect, it } from 'vitest';
import { fireEvent, screen, within } from '@testing-library/dom';
import { createMockBli, mount, cleanup, settle, type MockBli } from '@khimo/bli-app/mock';

afterEach(cleanup);
beforeEach(() => window.localStorage.clear());

const DOCUMENT = { project: 'Casa', version: 2, areas: [ … ] } as unknown as PublishingDocument;

let mock: MockBli;
async function opened(): Promise<void> {
  mock = createMockBli({ publishing: DOCUMENT, initialState: INITIAL });
  mount(() => <mock.Provider><Panel /></mock.Provider>);
  await screen.findByText('Casa');
  await settle();
}

it('sends each dialect its own volume command', async () => {
  await opened();
  mock.clearCommands();

  drag(sliderOf('Beoplay'), [0.5]);   // each pointer event followed by flush()
  mock.assertCommand(HALL, 'Volume level', { Level: '45' });
});
```

The template's `test/harness.tsx` has this as `mountMock(() => <Panel />)`
over the demo house, and a `fireEvent` that calls `flush()` after each
dispatch; a bare `fireEvent` from `@testing-library/dom` needs the `flush()`
yourself before asserting what the event drew.

`await screen.findByText(<project name>)` is a good "the document arrived"
barrier: it is the one string that only appears once the index is built.

**`clearCommands()` after the barrier**, not before — mounting sends the filter
and any startup queries, and a test that counts commands will otherwise count
those too.
