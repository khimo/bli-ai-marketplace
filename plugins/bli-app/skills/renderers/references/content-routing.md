# Content: who answers, and what gets sent

## Who searches what for a RENDERER (the contract)

The binding rule is the CONTENT_PROVIDER contract, `srt_content_provider.md`
§6 in the `bli-resource-types` skill. X is a provider type.

| Form | Serves | Published as |
|---|---|---|
| `CONTENT_PROVIDER` **capability** on a RENDERER | **only that RENDERER's own internal SOURCEs** | `configuration.contentProviderTypes` (CSV) |
| **standalone** resource of type `CONTENT_PROVIDER` | **every RENDERER whose SOURCEs play its type** | `configuration.providerType` (one type), usually in `global/global` |

1. **A RENDERER plays X** when one of its SOURCEs lists X in `providerTypes`,
   or its own `contentProviderTypes` contains X.
2. **Who searches X for a RENDERER**, in this order: the RENDERER itself,
   when its `contentProviderTypes` lists X (radio too, where it answers the
   radio queries); else a standalone `CONTENT_PROVIDER` whose `providerType`
   is X; else nobody — no tab for X.
3. **Search and browse go to the CONTENT_PROVIDER; play goes to the
   RENDERER**: `ADD_ITEM` (or `SET_CONTENT_ID`) on the RENDERER, `ID` the
   provider's item id, `PROVIDER_TYPE` X.
4. **Never use another RENDERER's capability.** It uses the account linked on
   that product and sees what that product can play.
5. **A standalone CONTENT_PROVIDER is not a RENDERER**: never listed among the
   players, never sent a player command.
6. **A provider's failure is its answer envelope** (`result` `invalid`,
   `unauthorized`, `unsupported` or `error`), not silence.

The SDK applies it; a panel asks the RENDERER and keeps no routing of its own:

```ts
const provider = createContentProvider(renderer);
const tabs = () => provider.browseTabs.filter((tab) => tab.canSearch);   // tracked: read where drawn
// tab: { providerType, label, host, standalone, canSearch, canBrowse }
await provider.searchPage({ providerType: tab.providerType, filter, type });  // sent to tab.host
await createContentPlayer(renderer).play(item);  // always the RENDERER (created in the component, not in the handler)
```

Never read `contentProviderTypes` or `providerType` yourself, never search on
another product, never show a CONTENT_PROVIDER as a device
(`isStandaloneProvider`); `/bli-app:audit` flags all three. Outside a
component: `browseTabs(index, renderer)`, `contentProvidersFor(index, renderer, p)`,
`resources.contentFor(renderer, p)`. A SOURCE marked `hidden` adds no tab.
The real case: a Sonos RENDERER (`contentProviderTypes: 'sonos,deezer'`, a
SOURCE with `providerTypes: 'sonos,uri,spotify,deezer'`) beside the Spotify
driver's `CONTENT_PROVIDER` (`providerType: 'spotify'`, ids `spotify:track:…`)
gets a Spotify tab whose search goes to the CONTENT_PROVIDER and whose play is
`ADD_ITEM` on the Sonos RENDERER with `PROVIDER_TYPE=spotify`. A Mozart
RENDERER is unchanged.

**Say it out loud when they differ.** "Spotify · plays on *Kitchen*". Without
that line a search that answers from somewhere else looks confused.

**Zones:** a standalone provider in a zone the user cannot access is not
offered: `/blgwpservices.json` leaves that zone out, and a client stating
version 2.0.4 or later gets it with `forbidden: true`.

**Not a device:** never list a resource of type `CONTENT_PROVIDER` in a zone
view; it is reached only through a RENDERER's content search.

**A NetworkLink `AV renderer`** publishes no `contentProviderTypes` and
declares only the radio queries, so it searches radio and nothing else,
unless a standalone provider of a type its SOURCEs play exists. When it
queues TIDAL or Deezer ids such a provider found, the NetworkLink limits
hold: `PROVIDER_TYPE` `deezer`, `tidal` or
`avContentServer`; **no Deezer album**; **no TIDAL artist**; TIDAL albums and
playlists are expanded track by track and may be cut short
(`legacy-av-renderer.md` §5).

`RADIO` is `'beoCloud:netRadio'`.

---

## Radio is tuned; music is queued

This is a contract, not a preference, and the SDK's `playContent()` applies it.
`SET_CONTENT_ID` is the radio command (URIs too); `provider.play(item)` sends
it for anything, so use `playContent()` unless you mean exactly that.

| provider | how |
|---|---|
| radio / `type === 'station'` | `SET_CONTENT_ID { PROVIDER_TYPE, ID }` — **tuned** |
| a provider this product queues (below) | `ADD_ITEM { ID, PROVIDER_TYPE, TYPE, PLAY_NOW, ART, DETAILS }` — **queued**; "Play" is the same with `PLAY_NOW=true` |
| `avContentServer` with `type === 'video'`, on a product declaring `SET_TV_CONTENT` | `SET_TV_CONTENT { ID, SECONDS, PROVIDER_TYPE: avContentServer }` — **played on the TV** (`renderer.playTvContent(id, seconds)`) |
| any other provider | tuned, via `SET_CONTENT_ID`; an explicit "add to queue" of it is **refused**, nothing sent — tuning would replace what is playing |

### Queued or tuned

Which providers a product queues is **published**, not a list the app keeps.
A provider is queued on a product when:

1. it is not radio (`beoCloud:netRadio`, `tuneIn`: tuned, always);
2. the product declares `ADD_ITEM`; and
3. the product publishes the provider: in `configuration.contentProviderTypes`
   (CSV), or in a published source's `providerTypes`.

Where the document's `specs` give `ADD_ITEM`'s `PROVIDER_TYPE` values, they
decide alone. The providers the standard has always queued (`deezer`,
`tidal`, `dlna`, `uri`, `upnp:contentDirectory`, `avContentServer`,
`kh:contentServer`) stay queueable on a product that publishes nothing: a
published list **adds**, it never narrows — `contentProviderTypes` says what
can be searched on a product, not everything it plays.

The provider value travels **verbatim**. For a provider admitted by what the
product publishes, `ADD_ITEM` carries what the item has — `ART` the largest
image, `DETAILS` from its artist, album and name — and the item's own `TYPE`.

In the app: `createContentPlayer(address).canQueueProvider(provider)` (or
`renderer.playqueue?.canQueue(provider)`) decides whether "Add to queue" is
offered; `play(item)` decides queued or tuned. **Never keep a provider
allowlist in app code** — it hides a provider a driver brings and offers one
the product cannot play.

**All six `ADD_ITEM` arguments are mandatory.** Leave one out and the gateway
still answers `e OK c … 1` and queues nothing. The gateway reads `ART` and
`DETAILS` for `uri` and `dlna`, `ART` alone for `avContentServer`, and ignores
both for the others it has always known; a provider a product publishes gets
both, from what the item has. The SDK still fills them for `deezer` and `tidal` (ignored
there, harmless) and sends `""` when there is nothing to send; a NetworkLink
product gets `DETAILS` empty. `TYPE` must be a value the resource declares:
`track`, `playlist` or `album` on a RENDERER (some products declare `track`
only). **An artist goes as `TYPE=playlist`** (for the catalogue providers; a
provider a product publishes is sent its item's own type) with its namespaced id unchanged
(`artist:<n>`): on a RENDERER `playlist` means "a container" and the product
expands it. An artist whose id is not namespaced is refused — browse it and
queue an album. `DETAILS` is exactly `artist:Miles Davis;album:Kind Of Blue;title:So What;`
— **no spaces around `:` or `;`**, keys case-sensitive, and inside a value
`:` `&` `=` `;` are written `%3A` `%26` `%3D` `%3B`.

A NetworkLink product that declares no `ADD_ITEM` but does declare
`Playqueue add <Provider> <type>` gets that instead, with
`{ 'Play now': bool, '<Type> id': id }`. The SDK handles it; a panel does not
need to know.

**Do not offer a "Queue" button for a station.** `playContent` routes radio to
`SET_CONTENT_ID` *before* it looks at `playNow`, so "Queue" on a station plays
it immediately — a control that does the opposite of its label.

```ts
const canAdd = (item, provider) =>
  item.type !== 'station' && player.canQueueProvider(item.providerType ?? provider);
```

---

## Query envelopes

The gateway does not answer the three content queries in the same shape. Get
these wrong in a mock and a parsing bug survives until the panel meets a real
box.

```jsonc
// SEARCH / BROWSE
{ "providerType": "tidal", "result": "valid", "total": 287,
  "items": [ { "id": "2178486", "name": "So What", "type": "track",
               "artist": "Miles Davis", "album": "Kind Of Blue",
               "trackNumber": 1, "images": ["…320x320.jpg"] } ] }

// SEARCH_RADIO_STATIONS — its own dialect: TERM not filter, results not items,
// title not name, and an images MAP not an array.
{ "totalCount": 4, "skipCount": 0,
  "results": [ { "id": "1022963300812989", "title": "BBC Radio 4",
                 "slogan": "…", "description": "…", "country": "United Kingdom",
                 "images": { "256x256": "http://static.airable.io/…png" } } ] }

// LIST_RADIO_FAVORITES — a BARE ARRAY
[ { "order": 0, "id": "1987713147420436", "title": "Babel 97.1 FM",
    "description": "…", "country": "Uruguay", "images": {} } ]

// LIST_PLAYQUEUE_ITEMS — `id` is the product's queue-entry id, never a content
// id; `type` is always "track"; there is no `duration`; a field the product does
// not know is ABSENT, not "". Entries normally arrive complete; an entry can
// arrive bare ({id, providerType, type}) — see play-queue.md.
{ "version": "7", "total": 2, "offset": 0,
  "items": [ { "type": "track", "providerType": "deezer", "id": "3c9a0d7e-…",
               "name": "Hey Jude", "album": "1", "artist": "The Beatles",
               "art": "https://…/1000x1000.jpg" },
             { "type": "track", "providerType": "deezer", "id": "7f21b4c2-…",
               "name": "Let It Be", "album": "Past Masters", "artist": "The Beatles" } ] }

// LIST_PLAYQUEUE_ITEMS, empty queue — `items` is an OBJECT
{ "version": "2", "offset": 0, "total": 0, "items": {} }
```

Never send `COUNT` to `LIST_PLAYQUEUE_ITEMS`: the query fails with `e CMD`. Ask
for the whole queue and page locally; `OFFSET` is optional. An entry with only
`id`, `providerType` and `type` gets a neutral placeholder — never the id as a
title.

`result` may be `unauthorized`, `invalid` or `error` — **the streaming
account link needs attention, not an empty library.** Say which;
`createContentBrowse` exposes the first two as `needsReauth`. Deezer is different:
its ids are numbers (convert them to strings), `images` has one URL, there is
no `result`, and `total` is the number of items **in this page** — keep asking
for the next `offset` until a page comes back shorter than `count`. `count`
goes up to 50; 51 fails with `e CMD`.

`searchPage()` / `browsePage()` normalise all of this to
`{ items, total, offset, result }`, and route radio to whichever query actually
answers it on that product. Use them rather than the raw `search`/`browse`.

---

## Refreshing the play queue

`PLAYQUEUE_VERSION` is the gateway's "has this changed?". The list is the
gateway's last copy of the product's queue, re-read a few seconds after the
product reports a change, and the version moves when that re-read is done —
about 2–3 s after a change, longer while a large add is in progress. Key the
read to it and cache against it; reopening the screen at the same version
costs nothing. Three limits, all observed:

- **A read straight after your own edit can still be the old queue.** Wait for
  the version to move.
- **A change during an ongoing re-read can be missed** until the next change.
  So offer the user a manual refresh — and **do not poll**.
- **After the product goes offline and comes back, the version counts again
  from 1**, so an old cached list can carry the same version. Discard any
  cached list when `ONLINE` goes true and when the session reconnects.

Do **not** key it to the capability object. A façade is rebuilt on every state
change, so that effect re-ran on every volume tick and — since a superseded
read is properly *aborted* — cancelled its own in-flight
`LIST_PLAYQUEUE_ITEMS`. On a live device pushing state continuously the queue
never arrived at all.

`canList` is `LIST_PLAYQUEUE_ITEMS`; `canReorder` needs both `REMOVE_ITEM` and
`MOVE_ITEM`. A NetworkLink product has a queue it can add to but not list —
asking anyway surfaces an error for something that is simply not a feature.

---

## Saving a content shortcut

Store the provider's id, not the command:

```ts
{ id: `${providerType}:${contentId}`, title, contentId, type, providerType, image }
```

For a **source** shortcut, store the source's **name** — not the id or the
command. The command is a property of the product it was found on, and the same
source on the product next door selects with a different id. Looking the name up
again at play time is what lets one card work on any product that has that
input, and lets the panel say "this product publishes no source called X"
instead of failing silently.
