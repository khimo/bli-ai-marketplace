# Play queue and content: building from the facts

Everything a queue view, a "play this" button and a music browser need, and
the SDK primitive for each. Tags: **[spec]** the SRT specification; **[observed]**
how the gateway behaves. Build visual first (bli-app:ui, "Visual
first"): the eye answers within a frame, the intent shows at once, and
nothing shows as done before the product reports it.

## 1. Acknowledged is not done

- [observed] `e OK c <message> N` means the address matched N resources. It
  does **not** mean the command ran, and the product's own answer never comes
  back over HIP.
- [observed] Every argument a command declares must be present, with a value
  its declared type accepts. One missing, or an enum value the resource did
  not declare, and the gateway still answers `e OK c … 1` and **runs
  nothing**.
- [observed] Booleans are `true`/`false` or `1`/`0`; other spellings are
  discarded.

So: send every declared argument (`""` for a string you have no value for),
never an enum value the resource did not declare, and confirm success only
from state that changes afterwards — `PLAYQUEUE_VERSION`, `PLAYQUEUE_INDEX`,
`NOW_PLAYING`, `MULTIROOM_ORIGIN`, the `LINK_RESULT` event. The SDK's
`addItem`/`playContent`/`enqueueContent` and `multiroom.link` already do the
first two; `/bli-app:verify` fails a step that sends a command the gateway
would drop.

## 2. Which products have a queue, and when it is the one playing

- [spec] A RENDERER's queue: `LIST_PLAYQUEUE_ITEMS`, `ADD_ITEM`, `CLEAR`,
  `SET_INDEX`, `REMOVE_ITEM`, `MOVE_ITEM`, `SET_SHUFFLE`, `SET_REPEAT`;
  states `PLAYQUEUE_INDEX` (0-based position of the playing item, `-1`
  unknown or past the end), `PLAYQUEUE_VERSION` (opaque; changes when the
  contents change), optionally `SHUFFLE` and `REPEAT` (`None`, `Current`,
  `All`).
- [observed] Only streaming inputs have a queue: Deezer, TIDAL, DLNA/UPnP,
  URL. `LIST_INPUTS` names, per input, whether it has the `PLAYQUEUE`
  capability. Radio, line-in, HDMI, Bluetooth and cast never do.
- [observed] When the product plays something not started from the queue,
  `NOW_PLAYING` describes that, and **`PLAYQUEUE_INDEX` can keep its last
  value**. Treat the index as the playing row only while the row at that
  position matches `NOW_PLAYING`.

```tsx
const queue = createPlayqueue(address);   // tracked getters: read them where they are drawn
queue.canList;        // declares LIST_PLAYQUEUE_ITEMS — a NetworkLink product does not
queue.index;          // PLAYQUEUE_INDEX as reported
queue.playingIndex;   // index, only while that row is what NOW_PLAYING shows
// never `const { playingIndex } = queue`: a copied getter is frozen at the copy
```

Put the "now playing" marker on `playingIndex`, never on `index` alone.
When it is undefined and something plays, show "Now playing · not from this
queue" above the list rather than marking a row.

## 2a. Following another product: show the leader first

- [observed] A product whose origin's JID (`jidOf(MULTIROOM_ORIGIN)`, the
  text after the first `:`) is not its own JID is following another product
  (`createPlaybackLeader` applies exactly that test). `INPUT` = `beolink` alone
  says nothing: it survives `UNLINK`. Its own queue is not
  what plays: its `PLAYQUEUE_INDEX` is `-1`, and `SET_INDEX` on it is
  acknowledged and changes nothing.
- [observed] On a follower, `SELECTED_SOURCE` is the **HIP address of the
  leading product**, and `SELECTED_SOURCE_INPUT` the leader's input (e.g.
  `deezer`). The leader is in the publishing document even when it sits in
  the unassigned-resources zone. Match the address whole against each
  resource's `configuration.hipAddress`; never split it on `/`.
- What to show for a follower, in this order:
  - the **leader's** now-playing (`NOW_PLAYING`, its details, its art),
    labelled as following that product;
  - the leader's queue, **only if the leader declares
    `LIST_PLAYQUEUE_ITEMS`**;
  - for a NetworkLink (`AV renderer`) leader, which declares no queue
    listing, now-playing only.
- [observed] A follower may mirror the leader's `NOW_PLAYING*` in its own
  states while its `CONTENT_ID` stays empty. Read the leader's.

```tsx
const playback = createPlaybackLeader(address);
const shown = () => (playback.following && playback.leader ? playback.leader.address : address);
const queue = createPlayqueue(shown);     // an accessor address: it follows the leader
// createPlayqueue(address).jumpTo refuses on a follower, before sending.
```

`createPlaybackLeader` is live state: whatever started the following. The
installer's product groups (`createFollowerStatus`) say which product *should*
follow which — a different question.

## 3. Reading the queue

- [spec] `i <qid> <resource>/LIST_PLAYQUEUE_ITEMS` answers
  `{ version, total, offset, items: [{ type, providerType, id, name?, art?,
  duration?, album?, artist? }] }`, in queue order.
- [observed] What B&O products answer — normally every entry complete:

  ```json
  {"version":"7","total":2,"offset":0,"items":[
   {"type":"track","providerType":"deezer","id":"3c9a0d7e-…","name":"Hey Jude","album":"1","artist":"The Beatles","art":"https://…/1000x1000.jpg"},
   {"type":"track","providerType":"deezer","id":"7f21b4c2-…","name":"Let It Be","album":"Past Masters","artist":"The Beatles","art":"https://…/1000x1000.jpg"}]}
  ```

- Render each entry's `name`, `artist`, `album` and art as returned.
- `id` is the product's own **queue-entry id** (a UUID): a row key only. It
  is not a content id and leads to no track: never send it as `ADD_ITEM`'s
  `ID`, never show it. The queue commands take positions (§5).
- `type` is always `track`; there is no `duration`.
- A field the product does not know is **absent**, not empty. [observed]
  An entry can arrive as only `{id, providerType, type}`. Seen on a product
  whose Deezer account was not usable: that product leaves `deezer` out of
  its `configuration.contentProviderTypes`, cannot look the track up, and
  cannot play it either. A product with the account answers the same entries
  complete. Only for such a row, show a neutral placeholder (a note glyph,
  "Track 3"): never the id, never an invented title. It is the exception,
  not the design.
- [unverified] While a bare entry plays, `NOW_PLAYING*` describe it.
  `createPlayqueue` fills its absent fields from them and remembers that under
  its id — only when `PLAYQUEUE_INDEX` was seen to move together with
  `NOW_PLAYING`, on the entry's own input, on a product not following
  another. `PLAYQUEUE_INDEX` is not reset when the product plays from
  elsewhere, and a wrong name is worse than none.
- Art in queue entries and `NOW_PLAYING_ART` is on provider hosts (§3a).
- An empty queue answers `"items": {}` (an object), not `[]`.
- [observed] Two views of the same queue need not ask twice:
  `createPlayqueue` shares one read per queue and version.
- **Never send `COUNT`**: it fails the query with `e CMD`. `OFFSET` is
  optional; ask for the whole queue and page locally.
- [observed] The answer is the gateway's last copy of the product's queue,
  refreshed a few seconds after the product reports a change: a read straight
  after your own edit can still be the old queue.

`createPlayqueue` does all of this: `items` are normalised (absent stays
absent, `{}` is `[]`), and it never sends `COUNT`.

`items` and `total` are an async read: pending under `<Loading>` until the
first list is in (a cached one draws at once), a first read that fails goes
to `<Errored>`, and a re-read keeps the list on screen while it is out
(`isPending(() => queue.items)` says so); one that fails keeps it too, with
the error in `queue.failure`. There is no `isLoading` or `error` to branch
on: put the list under a `<Loading>` with a skeleton of its rows, and an
`<Errored>` that says the queue could not be read.

### 3a. Artwork

- [observed] Art URLs in queue entries, search results and `NOW_PLAYING_ART`
  point at provider hosts: the Deezer CDN, the Deezer API, TIDAL's image
  host, radio directories.
- [spec — the installed app's Content-Security-Policy] Gateways from the
  release that widens the app policy load external `http:` and `https:`
  images, so provider art shows. Older gateways allow only the app's own
  directory, `/blob/` and `data:`: there provider art is blocked (it still
  loads in the dev server, which is why this is easy to miss).
- So: show the art, and give every image an `onError` fallback to a
  generated tile (initials or a glyph on a stable hue). The same build is
  then right on both, with no version check. Never fetch art with `fetch()`:
  only images are widened, not connections.

## 4. Refreshing

- [observed] `PLAYQUEUE_VERSION` moves after the gateway re-reads the
  product's queue: about 2–3 s after a change, longer while a large add is
  in progress. Re-read when it changes — `createPlayqueue` does.
- [observed] A change during an ongoing re-read can be missed until the next
  change. **Offer a manual refresh control** (`queue.refresh()`), quiet, in
  the queue's header.
- [observed] On a real gateway a panel that re-read on `PLAYQUEUE_VERSION`
  alone fell behind. Also call `queue.refresh()` when `NOW_PLAYING` changes —
  an event, never a timer.
- [observed] **Never re-read because your own command was acknowledged.**
  The gateway's copy refreshes about 2 s later, so a read on the `e OK`
  returns the old queue every time. Wait for `PLAYQUEUE_VERSION` (or
  `NOW_PLAYING`) to move.
- [observed] After the product goes offline and comes back, the version
  counts from 1 again. `createPlayqueue` drops what it read when `ONLINE` goes
  true again and when the session reconnects.
- **Never poll.**

## 5. Commands, with their confirmations

All indices are 0-based positions in the list you last read [spec]; the
gateway resolves them against its own last copy [observed]. If `version`
moved since you read, refresh before acting on a row.

| Command | Arguments | Primitive / method | Done when |
|---|---|---|---|
| `SET_INDEX` | `INDEX` | `queue.jumpTo(i)` | `PLAYQUEUE_INDEX` becomes `i` and `NOW_PLAYING` the row |
| `REMOVE_ITEM` | `INDEX` | `renderer.playqueue.removeAt(i)` | `PLAYQUEUE_VERSION` moves and the row is gone |
| `MOVE_ITEM` | `FROM`, `TO` | `renderer.playqueue.move(from, to)` | `PLAYQUEUE_VERSION` moves and the row is there |
| `CLEAR` | — | `renderer.playqueue.clear()` | `PLAYQUEUE_VERSION` moves and the list is empty |
| `SET_SHUFFLE` | `SHUFFLE` (boolean) | `renderer.playqueue.setShuffle(on)` | `SHUFFLE` reports it |
| `SET_REPEAT` | `REPEAT` (`None`, `Current`, `All`) | `renderer.playqueue.setRepeat(mode)` | `REPEAT` reports it |

- [observed] Acknowledged does not mean done. A position the gateway's copy
  does not have, or a product that refuses, changes nothing and reports
  nothing.
- **Show `PLAYQUEUE_INDEX` as confirmed, never predicted.** The SDK does not
  overlay it: `queue.intendedIndex` is the row a jump in flight asked for.
  The same holds for "now playing" anywhere — a deck, a tile, a marker.
  An optimistic overlay suits a fader under a finger; on "now playing" it
  shows a success nobody saw (a panel moved its ▶ at once, and the product
  never moved there). Draw the intent (bli-app:ui §0d, "Visual
  first"); the confirmed state moves the marker.

The row the user chose breathes at once; the ▶ marker follows the confirmed
index; when the window ends without it moving, the row settles back and the
app logs the unmet condition (`bli-app:ui` §0d): no label on screen.

```tsx
type Queue = ReturnType<typeof createPlayqueue>;

function QueueRow(props: { i: number; item: PlayqueueItem; queue: Queue }) {
  // Read props and getters where they are drawn: the component runs once.
  const chosen = () => props.queue.intendedIndex === props.i;   // in flight: draw it at once
  const playing = () => props.queue.playingIndex === props.i;   // confirmed: the marker
  return (
    <button
      class="queue-row"
      data-intent={chosen() ? '' : undefined}            // the quiet heartbeat (template CSS)
      aria-busy={chosen() || undefined}
      aria-current={playing() ? 'true' : undefined}
      onClick={() => void props.queue.jumpTo(props.i).catch(() => undefined)}
    >
      <span aria-hidden="true">{playing() ? '▶' : ''}</span>
      <span>{props.item.name ?? `Track ${props.i + 1}`}</span>
      <Show when={props.item.artist !== undefined}><span>{props.item.artist}</span></Show>
    </button>
  );
}

<Loading fallback={<QueueSkeleton />}>
  <For each={queue.items ?? []}>{(item, i) => <QueueRow i={i()} item={item} queue={queue} />}</For>
</Loading>

// The outcome, once: acknowledged and never confirmed. Logged with what was not met, never drawn (the row simply
// stays where the product reports it).
const command = createResourceCommand(address);
createEffect(() => command.settled, (settled) => {          // a tracked getter: read it in the compute
  if (settled?.command === 'SET_INDEX' && (settled.outcome === 'timedout' || settled.outcome === 'rejected'))
    console.warn(`[bli] ${productName}: SET_INDEX ${settled.outcome === 'rejected' ? `refused by the gateway: ${settled.reason ?? 'no reason given'}` : 'timed out'}; expected PLAYQUEUE_INDEX=${settled.intent['PLAYQUEUE_INDEX']}`);
});
```

A queue past about 100 rows is virtualized (`bli-app:ui`, "Rendering
performance": `createVirtualizer` from `@khimo/bli-app/virtual`).

No spinner, no "Playing!" toast: the marker arriving on the row is the
confirmation.

## 6. Adding: `ADD_ITEM`

[spec] `c <resource>/ADD_ITEM?ID=…&PROVIDER_TYPE=…&PLAY_NOW=…&TYPE=…&ART=…&DETAILS=…`
— **all six are mandatory**.

| Argument | Spec | Observed behaviour |
|---|---|---|
| `ID` | content id, in the provider's format | Deezer: the bare id from search (`3135556`). TIDAL: tracks bare (`2178486`); albums and playlists **with** their prefix, exactly as search or browse returned them (`album:…`, `playlist:…`). `upnp:contentDirectory`: `<objectId>@<contentDirectoryUrl>`. `uri`/`dlna`: the stream URL. |
| `PROVIDER_TYPE` | see CONTENT | B&O products: `deezer`, `tidal`, `dlna`, `uri`, `upnp:contentDirectory`, `avContentServer`. Radio (`beoCloud:netRadio`) cannot be queued: tune it with `SET_CONTENT_ID`. |
| `TYPE` | `track`, `playlist`, `album` | Only a value the resource declares. `artist` is not accepted on B&O RENDERERs: browse the artist and queue its albums. Some products declare `track` only. |
| `PLAY_NOW` | Boolean | `true` starts this item now and replaces anything still being loaded from a previous selection. |
| `ART` | URL | Send it for every provider: the largest image you have, or `""`. [observed] For Deezer it did not come back in the queue listing — the listing's metadata is the product's own. |
| `DETAILS` | like `NOW_PLAYING_DETAILS` | Send it for every provider. Exactly `artist:Miles Davis;album:Kind Of Blue;title:So What;` — **no spaces around `:` or `;`**, keys case-sensitive; inside values `:` `&` `=` `;` are `%3A` `%26` `%3D` `%3B`. `""` when there is nothing. |

- [observed] For Deezer and TIDAL the product looks up title, artist and
  cover itself, when its account for that provider is usable. [unverified]
  What you sent in `ART`/`DETAILS` is not what the listing shows for them;
  send it anyway, it is the only label a product without the account could
  ever show.
- [observed] `configuration.contentProviderTypes` lists the providers the
  product can play right now. A Deezer or TIDAL item queued on a product that
  leaves it out stays bare and does not play. The SDK refuses that add before
  sending, with a sentence; offer the provider only where it is listed.
- [observed] An album or playlist can take seconds per track: the queue
  fills progressively, and `PLAYQUEUE_VERSION` keeps moving while it does.

- [rule] **Which providers a product queues is published**: `ADD_ITEM`
  declared and the provider in `contentProviderTypes` or a published source's
  `providerTypes`, never radio; the standard's catalogue and file providers
  stay queueable where nothing is published; a published `ADD_ITEM` spec's
  `PROVIDER_TYPE` decides alone. A provider a driver brings is queued with
  its value verbatim, `ART`/`DETAILS` from what the item has, and its own
  `TYPE`. Ask `canQueueProvider(provider)`; never keep a provider list
  (bli-app:renderers → `references/content-routing.md`, "Queued or
  tuned").

```tsx
const player = createContentPlayer(address);   // methods, and canQueue: a tracked getter
await player.play(item);       // tuned (radio) or queued with PLAY_NOW=true — all six arguments
await player.enqueue(item);    // queued with PLAY_NOW=false; refused for a provider it does not queue
const offerAdd = () => item.type !== 'station' && player.canQueueProvider(item.providerType ?? provider);
const outcome = await player.playAndConfirm(item);   // queued | nothingQueued | unverifiable
```

The SDK refuses — before sending — a provider or type the resource does not
declare, an artist on a RENDERER, and on a NetworkLink product a Deezer album
or a Deezer artist (a TIDAL artist or album is expanded into its tracks
there), each with a sentence saying why. Show that sentence; do not
offer the control for an item it would refuse (an artist row opens, it does
not play). "Play all" is `clear()` then `play(container)`.

## 7. Browsing and search (RENDERER with `CONTENT_PROVIDER`)

- [spec] `SEARCH(providerType, filter, type, offset, count)`,
  `BROWSE(providerType, type, offset, count, id)`,
  `CONTENT_DETAILS(providerType, id)`. Parameter names are lowercase. The
  answer envelope is not specified.
- [observed] B&O RENDERER: `SEARCH` answers `tidal` (declared) and `deezer`;
  `BROWSE` and `CONTENT_DETAILS` answer `tidal` only; `count` up to 50 (51
  fails with `e CMD` — the SDK clamps it).

```
i q1 <renderer>/SEARCH?providerType=tidal&filter=miles&type=track&offset=0&count=20
e OK q1 1
n q1 0 {"providerType":"tidal","result":"valid","total":287,"items":[{"type":"track","id":"2178486","name":"So What","artist":"Miles Davis","album":"Kind Of Blue","trackNumber":1,"url":"…","images":["…320x320.jpg","…640x640.jpg","…1280x1280.jpg"]}]}
```

| Item type (TIDAL) | id | How to open it | How to play it |
|---|---|---|---|
| track | `2178486` | — | `ADD_ITEM TYPE=track` |
| album | `album:<n>` | `BROWSE id=album:<n>` → tracks | `ADD_ITEM TYPE=album ID=album:<n>` |
| playlist | `playlist:<uuid>` | `BROWSE id=playlist:<uuid>` → tracks | `ADD_ITEM TYPE=playlist` |
| artist | `artist:<n>` | `BROWSE id=artist:<n>` → **albums** | not directly: queue an album |

- [observed] TIDAL `BROWSE` with no `id` returns the user's favourites of
  that `type`, not a category list.
- [observed] `result` can be `unauthorized`, `invalid` or `error`: the
  streaming account link needs attention. That is not an empty library: say
  so (`createContentBrowse().needsReauth`).
- [observed] Deezer search: ids are numbers (the SDK makes them strings),
  `images` has one URL, and `total` is the number of items **in this page**:
  more comes while a page is full. `createContentBrowse().hasMore` handles both.
- [observed] Radio, which every B&O product answers:
  `SEARCH_RADIO_STATIONS?TERM=…` → `{ totalCount, skipCount, results: [{ id,
  title, slogan, description, country, language, images: { "64x64": …,
  "256x256": … } }] }`; `LIST_RADIO_FAVORITES` → a **bare array** of the
  same records plus `order` (first 50); `GET_RADIO_METADATA?STATION_ID=…` →
  one station. Play a station with
  `SET_CONTENT_ID?PROVIDER_TYPE=beoCloud:netRadio&ID=<id>`; it cannot be
  queued.

```tsx
// The query is an accessor: a new filter starts again from page one, as a transition.
const browse = createContentBrowse(address, () => ({ providerType: 'tidal', filter: filter(), type: 'album' }));
const radio = createRadio(address);       // search(term), favorites(), tune(station)
const provider = createContentProvider(address);   // browseTabs, canSearch, canBrowse, browsePage…
// browse.items is pending under <Loading> until the first page; a first page
// that fails goes to <Errored> (contentFailureOf(error) types it).
```

## 8. NetworkLink products (`AV renderer`)

- [observed] They can add to the queue but **cannot list it, jump in it,
  reorder it or remove from it**; there is no `PLAYQUEUE_INDEX` or
  `PLAYQUEUE_VERSION` (`createPlayqueue().canList` is false). Clearing is
  `Playqueue clean` (`renderer.playqueue.clear()` picks it). `SET_SHUFFLE`
  and `SET_REPEAT` exist.
- [observed] `ADD_ITEM` accepts `PROVIDER_TYPE` `deezer`, `tidal`,
  `avContentServer` only, and `TYPE` `track`, `album`, `artist`, `playlist`;
  `ART` and `DETAILS` are still required (`""`).
  - Deezer: `track` and `playlist` work. **Do not queue a Deezer album
    here** (unknown result).
  - TIDAL: tracks work. Albums and playlists are expanded track by track
    and may be cut short. Do not queue an artist.
- [observed] The only browsing they offer is radio. TIDAL or Deezer search
  must run on a RENDERER that answers it.
- [observed] A NetworkLink product playing Deezer publishes `CONTENT_ID` =
  the provider's track id, and details as `type: StoredMusic; duration: 203;
  artist: …; album: …; genre: ` — `key: value; ` with spaces. A RENDERER's
  are `key:value;` without. The SDK's `parseDetails` reads both and drops
  empty fields.
- [observed] Older add commands with spaced names: `Playqueue add Deezer
  playlist` (`Playlist id`, `Play now`), `Playqueue add URL` (`URL`,
  `Cover`, `Play now`), `Playqueue add TuneIn station` (`Station id`,
  `Name`, `Play now`).

## 9. Not known yet — what to do meanwhile

- **Why a product lists some entries with no metadata.** Seen only in a
  following product's idle queue so far. Show the placeholder for that row
  only; never the id; never an invented title.
- **No query turns a queue id into a title** [unverified]. `SEARCH` is
  free text, and `CONTENT_DETAILS`/`BROWSE` take a provider content id,
  which a queue entry does not carry.
- **Whether `SET_INDEX` works while the product plays something outside its
  queue.** Wait for `PLAYQUEUE_INDEX` and `NOW_PLAYING` to confirm; if
  neither changes, the product did not move: the queue shows what it
  reports, and the app logs the unmet condition (never a visible label).
- **Whether a declared query enum (`SEARCH`'s `providerType`) is enforced.**
  Offer only what a product answers; treat `e CMD` as "not available here".
- **How much of a TIDAL album a NetworkLink product queues.** Do not promise
  a complete album there.
