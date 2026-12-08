# Dialect tables

Copy these into the panel's own model layer. They are **candidate lists**, not
type switches: resolve against what the resource declares and take the first
match. A key with no match means the product cannot do that thing.

## Where each entry comes from

Marked, because a candidate nobody has seen is a guess sitting in a lookup
table, and guesses in lookup tables are invisible:

| mark | meaning |
|---|---|
| **(gw)** | as the gateway declares it for that type — the strongest source there is: it is what the gateway accepts |
| **(doc)** | observed in a captured `/blgwpservices.json` from a real gateway |
| **(SRT)** | defined by the SRT specification and in the SDK's built-in table |
| **(panel)** | taken from a shipped panel's code, not observed anywhere else |

An unmarked candidate costs nothing when it is wrong — the resolver simply
never matches it — but do not let one become the basis for a claim about what a
product *does*.

---

## States

```ts
const STATE_ALIASES = {
  volume:            ['VOLUME', 'volume'],
  mute:              ['MUTE', 'mute', 'MUTED'],
  playState:         ['STATE', 'state'],
  nowPlaying:        ['NOW_PLAYING', 'nowPlaying'],
  nowPlayingDetails: ['NOW_PLAYING_DETAILS', 'nowPlayingDetails'],
  art:               ['NOW_PLAYING_ART', 'nowPlayingArt'],

  // MULTIROOM_ORIGIN on a RENDERER, sourceUniqueId on an AV renderer.
  // Both carry [sourceId:]productJid@domain — which is why ONE comparison
  // works across both families.
  multiroomOrigin:   ['MULTIROOM_ORIGIN', 'sourceUniqueId'],
  multiroomType:     ['MULTIROOM_TYPE'],

  selectedInput:     ['SELECTED_SOURCE_INPUT', 'selectedSourceInput'],

  // A name fit to show a person — only NetworkLink products report one.
  // SELECTED_SOURCE is deliberately NOT here: it is the ADDRESS of the
  // resource that handles the source. INPUT is an input address. Neither is
  // a label. Name a RENDERER's source by looking selectedInput up in the
  // published sources.
  sourceName:        ['sourceName'],

  online:            ['ONLINE', 'online'],
  playqueueVersion:  ['PLAYQUEUE_VERSION', 'playqueueVersion'],
  contentId:         ['CONTENT_ID', 'contentId'],   // same spelling on both
} as const;
```

Note `NOW_PLAYING_ART` is UPPERCASE **even on AV renderers** in real captures.
The alias list covers both spellings, so this costs nothing — but do not
"tidy" it into a case rule.

## Commands

```ts
const COMMAND_ALIASES = {
  //             ┌── RENDERER (doc + SRT)   ┌── AV renderer
  standby:     ['STANDBY',    'Standby'],       // both (doc)
  turnOn:      ['TURN_ON',    'Turn on'],       // TURN_ON (doc); 'Turn on' UNOBSERVED
  play:        ['PLAY',       'play', 'Play'],  // PLAY (doc); lower/Title (panel)
  pause:       ['PAUSE',      'pause', 'Pause'],
  stop:        ['STOP',       'stop', 'Stop'],
  next:        ['NEXT',       'next', 'Next'],
  previous:    ['PREV',       'previous', 'Previous'],
  setVolume:   ['SET_VOLUME', 'Volume level'],  // SET_VOLUME (SRT); 'Volume level' (gw)
  setMute:     ['SET_MUTE'],                    // (doc, RENDERER only)
  selectInput: ['SELECT_INPUT'],                // (doc, RENDERER only)
  link:        ['LINK'],                        // (doc, RENDERER only)
  unlink:      ['UNLINK'],                      // (doc, RENDERER only)
} as const;
```

The lowercase and Title-case transport spellings come from the **panel** that
preceded this one, which sent them to AV renderers. **No captured document
declares any of them**, and the capture examined declares no transport on those
products at all — so in practice they never match, and the panel correctly
disables the transport. Keep them as harmless candidates; do not treat their
presence as evidence that such a command exists.

**In the document examined, NetworkLink products declare no transport at
all.** Their published command list is `ADD_ITEM`, `All standby`, `Channel selection`, `Expand`,
`Link to source by id`, `Master volume adjust/level`, `Picture …`,
`Playqueue add <Provider> <type>`, `Playqueue clean`, `Reboot`,
`Recall/Save profile`, `SET_CONTENT_ID`, `SET_REPEAT`, `SET_SHUFFLE`,
`Select channel[…]`, `Select source[ by id]`, `Send command`, `Send digit`,
`Sound mode`, `Speaker group`, `Stand position`, `Standby`,
`Volume adjust/level` — and no `play`/`pause`. Disable the transport; do not
send lowercase verbs on the chance they exist.

## Argument names the spec table does not carry

Keyed by the **verbatim wire name**, never by resource type:

```ts
const ARGUMENT_NAMES = {
  SET_VOLUME:     'VOLUME',     // (SRT) — in the SDK's built-in table
  SET_MUTE:       'MUTE',       // (SRT)
  SELECT_INPUT:   'INPUT',      // (SRT)
  'Volume level': 'Level',      // (gw) — int 0..90
};
```

`'Volume level' → 'Level'` is what the gateway declares for an AV renderer:
the command `Volume level`, its one argument `Level`, an integer from 0 to 90.

It reaches no panel over the wire because real gateways ship no `specs` table,
so it still has to be carried — but it is no longer a guess.

---

## Deriving the join step

The SDK plans it — `joinPlan(joiner, experience)` (or `createMultiroom().joinPlan`)
— from what the joiner declares:

```
declares LINK                    → LINK { MULTIROOM_ID: <source id>, MULTIROOM_TYPE }
declares Link to source by id    → "Link to source by id" { sourceUniqueId: <source id> }
neither                          → unavailable, with the reason: disable the control
```

`MULTIROOM_TYPE` is mandatory: without it, or sent empty, the gateway still
answers `e OK c … 1` and nothing happens. It is **the type both sides
share**: the first entry of the joiner's published `multiroomTypes` that the
source being joined (its own `multiroomTypes` where published, else the
leader's) also lists; a side publishing none counts as `beoLink`. No shared
type: unavailable, with the reason — the legacy `Link to source by id`
included, though it carries no type (SKILL.md, "Who can link with whom").

The source id is **the experience's**, unchanged: what a member reports as
`<prefix>:<jid>` — the leader's own origin, or an AV renderer member's
`sourceUniqueId`. A RENDERER follower's bare JID does not say which source,
and a prefix is never composed or translated. No such member: the join is
unavailable until the leader reports one.

Bringing a product in is `expandPlan(leader, target)`: `EXPAND` /
`Expand`, always with the **target's device JID** (`ownJidOf(target)`), and
only to a target that shares a multiroom type with the leader — `EXPAND`
carries the first of the leader's types the target also lists.

## Selecting a source

```ts
function selectSourceSteps(dialect, source) {
  // AV renderer: the document publishes the whole command.
  if (source.select?.length) return source.select;

  // RENDERER: an input address, selected by the SRT command.
  const name = dialect.command('selectInput');
  if (!name || source.input === undefined) return [];
  return [{ command: name, params: { INPUT: source.input } }];
}
```

A published `select` may be **compound** and may carry
`{ delay: ms }` steps. Run it through the façade's `run(descriptor)`, which
sequences it and honours the delays — those are device timing requirements, not
synchronisation sleeps.

## The product's own multiroom id

```ts
function publishedMultiroomId(index, resource) {
  const configured = resource.configuration['multiroomId'];
  if (typeof configured === 'string' && configured !== '') return configured;   // RENDERER

  // AV renderer: not in configuration at all — every source carries it.
  for (const source of index.sourcesOf(resource.address)) {
    const raw = source.raw;
    for (const key of ['multiroomId', 'sourceId']) {
      const value = raw[key];
      if (typeof value === 'string' && value.includes('@')) return value;
    }
  }
  return undefined;
}
```

## Naming the source a product is on

```ts
function sourceLabel(state, sources) {
  const published = sources.find(s => s.input !== undefined && s.input === state.selectedInput);
  if (published?.name) return published.name;              // "Line-In"

  const reported = state.sourceName.trim();                // NetworkLink: "Tidal"
  if (reported === '' || reported.includes('/') || reported.includes('://')) return undefined;
  return reported;
}
```

Returning `undefined` is the right answer for "a source we cannot name" —
better than a HIP address, and better than an empty string that reads as a bug.

---

## Now playing

`NOW_PLAYING` is a display line. A `RENDERER` reports **the title alone**,
with the artist in `NOW_PLAYING_DETAILS` (seen on a live wire:
`NOW_PLAYING=<title>`, the artist in the details) — so seed a demo house the
same way, or a row that matches on the title never matches in the demo. Older
panels and some products show `"Artist - Title"`, or just a station name:
where it carries `' - '` and the details name no artist, split on it and keep
the remainder as the title, so `"A - B - C"` gives artist `A`, title `B - C`.

`NOW_PLAYING_DETAILS` arrives in **two** shapes:

- the SRT's `key:value;key:value;` list — `parseDetails()` from the SDK;
- a newline form NetworkLink products emit — `Album: …\nArtist: …`.

Handle both; guess nothing beyond that. Show whichever of artist/title exists
rather than dropping an artist-only reading.

`NOW_PLAYING_ART` is a URL, a `data:` URI, or **bare base64 with no prefix**.
Pass the first two through, give the third its prefix, and return `undefined`
for anything too short to be an image — a broken `<img>` on every tile reads as
a broken panel.
