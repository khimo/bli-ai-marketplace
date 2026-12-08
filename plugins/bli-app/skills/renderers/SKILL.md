---
name: renderers
description: The two BLI renderer SRTs and how to speak to both — RENDERER, the current standard for every product, and AV renderer, the legacy type used ONLY for B&O NetworkLink products — plus multiroom identity, joining, volume, sources and content routing. Use for any panel touching audio or video products, multiroom experiences, joining or unjoining speakers, source selection, or playing content on a product.
---

# Two renderer SRTs, one panel

## Which is which — get this right first

**These are two different resource types, not two flavours of one.** They share
the SDK's `Renderer` façade and almost nothing else: different state names,
different command names, different argument names, different ranges.

**`AV renderer` is the LEGACY type, and it is used for B&O NetworkLink
products and nothing else.**

**`RENDERER` is the current standard, and it is used for everything else.**

```
AV renderer  →  NetworkLink products only          (legacy)
RENDERER     →  every other product                (the standard)
                Mozart B&O, third-party amplifiers,
                televisions, anything a driver implements
```

The distinction is **which spec the resource implements**, not who made the
box. `RENDERER` does *not* mean "Mozart" — Mozart products happen to be
RENDERERs, and so is a driver somebody wrote last week. Reading `RENDERER` as
"the B&O one" is the mistake this section exists to prevent.

| | `AV renderer` | `RENDERER` |
|---|---|---|
| status | **legacy** | **current standard** |
| used for | B&O NetworkLink products only | everything else |
| defined in | a section of the general resources specification (2014) — there is no AV renderer document | the SRT specification's renderer chapter (2019, revised 2025) |
| states | `volume` `state` `sourceUniqueId` `sourceName` (camelCase) | `VOLUME` `STATE` `MULTIROOM_ORIGIN` `SELECTED_SOURCE_INPUT` |
| commands | `"Volume level"` `"Standby"` `"Select source by id"` (spaced, capitalised) | `SET_VOLUME` `STANDBY` `LINK` `SELECT_INPUT` (`UPPER_SNAKE`) |
| transport | in the capture examined, **none declared at all** | `PLAY` `PAUSE` `NEXT` `PREV` |
| own multiroom id | only on each `source`, as `sourceId` | `configuration.multiroomId` |
| content providers | **none published** | `configuration.contentProviderTypes` |

The two meet in one published place: the SRT specification defines the well-known
multiroom type **`beoLink`** as covering *"B&O AV renderer **and** RENDERER
resources"*. That is why one panel can link across both.

A new installation should be all `RENDERER`. A panel still supports the legacy
type because real houses have NetworkLink products in them.

## The gateway's declarations are the only description of `AV renderer`

Nothing published describes that type's arguments:

- **there is no AV renderer specification.** It is a section of the general
  resources specification that lists command *names* and then explicitly
  declines to fix their arguments — those commands are *"BNR Protocol based
  and the option list of commands attributes are **Product Dependent**"*;
- **real gateways publish no `specs` table**, so nothing arrives over the wire
  either: a command reaches a panel as a bare name with zero parameters;
- so its command names, argument names, types and ranges are what the gateway
  declares for it — collected in this skill's tables
  (`references/legacy-av-renderer.md`, `references/dialect-tables.md`). Use
  those tables and the names the resource declares.

**This skill never widens the folders you may read.** When these tables are
silent and the answer would be in a driver's or the gateway's source, read
it only if the user has given you access to that folder. Otherwise ask the
user, or degrade: resolve from what the resource declares, disable what it
does not, and say what you could not confirm. (An agent once followed an
older wording of this skill out of the folders it was allowed; the user's
scope wins over any skill.)

**Never infer an `AV renderer` wire name from `RENDERER`** — they were
designed years apart and agree on almost nothing. Three worked examples, as
the gateway declares them:

| | `RENDERER` | `AV renderer` |
|---|---|---|
| set volume | `SET_VOLUME` / `VOLUME` / **0–100** | `Volume level` / `Level` / **0–90** |
| join | `LINK` / `MULTIROOM_ID`+`MULTIROOM_TYPE` | `Link to source by id` / `sourceUniqueId` |
| bring in | `EXPAND` / `MULTIROOM_ID` (device JID) + `MULTIROOM_TYPE` | `Expand` / `multiroomId` (device JID) |
| transport | `PLAY` `PAUSE` `NEXT` `PREV` | **none registered at all** |

`RENDERER`'s own contract is a real specification — the SRT specification's
renderer chapter — and that one is authoritative for it.

## Acknowledged is not done — on both types

`e OK c <message> N` means the address matched N resources. It does **not**
mean the command ran, and the product's own answer is never reported over
HIP. Every argument a command declares must be present, with a value its
declared type accepts: a missing argument, or an enum value the resource did
not declare, is still answered `e OK c … 1` — and **nothing executes**. So:

- send every declared argument, the empty string for a string you have no
  value for;
- never send an enum value the resource did not declare;
- booleans are `true`/`false` or `1`/`0` — other spellings are discarded;
- confirm success only from state that changes afterwards
  (`PLAYQUEUE_VERSION`, `NOW_PLAYING`, `MULTIROOM_ORIGIN`, the `LINK_RESULT`
  event), never from the acknowledgement.

**A command acknowledged with no effect: check your own line first.** Before
suspecting the product (a source it is on, an account it lacks), put the exact
wire line beside the command's declared arguments — `node
${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs <TYPE or capability>` for a `RENDERER`,
the tables below for an `AV renderer`. Every declared argument must be on the
line, empty if need be. Both real misses so far were ours: an `ADD_ITEM` sent
with four of its six arguments (no `ART`, no `DETAILS`) was answered `e OK c …
1` by two different products and played nothing; a `LINK` without
`MULTIROOM_TYPE` (the product had published no `multiroomTypes`) likewise. A
helper that builds the line for you can drop arguments too: read the line it
sent, not the call you made — a dev HIP log (`bli-app:running`, "Wire
evidence") shows it.

> **The specification has since moved on, and this skill still holds.** The
> plugin carries the current SRT spec (`bli-app:resources` →
> `references/srt-spec.json`, read with `scripts/srt.mjs`), which replaced the
> older renderer and resources chapters. It now has an `AVRENDERER` card — but
> that card lists command *names* only and still calls their arguments
> *"product-dependent (BNR protocol)"*: no `Level` range on `Volume level`, and
> no `Select source by id` / `Link to source by id` at all. So for the legacy
> type the tables below remain the only argument detail there is; a command
> missing from the card is not evidence it does not exist.
> For `RENDERER`, `srt.mjs RENDERER` prints the capability composition (and the
> spec's older single `RENDERER` card after it): where the spec states a fact,
> it wins over this skill.
> FIXME: walk `dialect-tables.md`'s RENDERER rows against the capability cards
> (`srt.mjs VOLUME`, `PLAYER`, `MULTIROOM`, …) — not yet done.

| reference | read it when |
|---|---|
| `references/renderer-spec.md` | the standard: capabilities, what is mandatory, the BLI's built-in states and commands |
| `references/legacy-av-renderer.md` | the legacy type, as the gateway declares it: states with ranges, the full command surface, the join arguments, why the casing is inconsistent |
| `references/dialect-tables.md` | the alias tables and the join derivation, with each entry's provenance |
| `references/content-routing.md` | who can answer a search, and tuned-vs-queued |
| bli-app:resources → `references/play-queue.md` | building the queue view and the browser from the facts, primitive by primitive |

---

## 1. Never branch on the type name

The old panels did `if (spec.type === 'AV renderer')`. Do not. Two products of
the *same* SRT can declare entirely different subsets — the SRT specification marks
most of a capability's surface optional — so the type name does not decide
anything, and a driver that spells things a third way is invisible to a switch.

**Ask the document what this resource actually declares, and take the first
candidate that is there:**

```ts
const STATE_ALIASES = {
  volume:          ['VOLUME', 'volume'],
  playState:       ['STATE', 'state'],
  multiroomOrigin: ['MULTIROOM_ORIGIN', 'sourceUniqueId'],
  selectedInput:   ['SELECTED_SOURCE_INPUT', 'selectedSourceInput'],
  …
};
const state = (key) => STATE_ALIASES[key].find(n => declaredStates.has(n));
```

Same for commands. A product that declares none of the candidates **cannot do
that thing** — so disable the control rather than sending a command that would
match nothing. `e OK c <msg> 0` is a failure, and a panel that ignores it shows
a button that does nothing and reports success.

Full alias tables, argument names and the join derivation:
`references/dialect-tables.md`.

---

## 2. Two states that are traps

- **`SELECTED_SOURCE` is not a name — the spec says so.** The SRT
  specification defines it as a **built-in state the BLI maintains**, holding *"the address
  of the selected source"*, with `SELECTED_SOURCE_INPUT` holding *"the input
  address on the resource that contains it"*. Neither is a driver's doing and
  neither is a label: observed values look like
  `global/Derecha/RENDERER/Beosound 2`. Put one on a tile and you have shouted
  a HIP address at a person.

  Name a source by looking `SELECTED_SOURCE_INPUT` up in the published
  `sources` and using that source's `name`. A NetworkLink product's
  `sourceName` *is* a friendly name and can be shown as-is.
- **`INPUT` is an input address** (`tv://mainTv/com.disney.disneyplus-prod`),
  not a label either.

---

## 3. Multiroom identity: compare by JID, join with the leader's source id

A source id is `<prefix>:<jid>`, and a JID is
`<type>.<item>.<serial>@products.bang-olufsen.com`. The SDK carries the whole
rule (`jidOf`, `ownJidOf`, `experiencesOf`, `joinPlan`, `expandPlan`,
`leavePlan`, and the primitives `createExperiences` / `createMultiroom`): use it rather
than re-deriving any of this.

- **`jidOf(id)` is the text after the first `:`** (the whole id when there is
  none). JIDs compare by **equality**, never by substring or a regex over part
  of the JID.
- **A product's own JID** is `configuration.multiroomId` on a RENDERER. An AV
  renderer publishes none: its JID is the one its published `sources[].sourceId`
  all carry.
- **The experience a product plays** is `jidOf` its origin state
  (`MULTIROOM_ORIGIN`, else the legacy `sourceUniqueId`). It is **following**
  when that JID is not its own. A leader reports `<prefix>:<its own jid>`; a
  RENDERER follower reports the leader's **bare** JID and `SELECTED_SOURCE` the
  leader's address. `INPUT=beolink` survives `UNLINK` and says nothing.

**Two silent products are not in the same experience.** An empty origin is no
experience; guard it.

### Where the join id comes from

From the experience, **unchanged**: the source id a member reports as
`<prefix>:<key>` — the leader's own origin, or an AV renderer member's
`sourceUniqueId`. Never compose a prefix (not from `SELECTED_SOURCE_INPUT`,
not from a published source, not from the product's own id) and never
translate one into another (`radio:` stays `radio:`). When no member reports a
source id the join is unavailable — say so, and wait for the leader to report
it.

### The commands

| | RENDERER | AV renderer |
|---|---|---|
| join | `LINK{MULTIROOM_ID: <source id>, MULTIROOM_TYPE}` | `Link to source by id{sourceUniqueId: <source id>}` |
| bring a product in | `EXPAND{MULTIROOM_ID: <target's device JID>, MULTIROOM_TYPE}` | `Expand{multiroomId: <target's device JID>}` |
| leave | `UNLINK` | `Standby`, **only while following** — on a leader it switches the product off |

- `MULTIROOM_TYPE` is **the type both products share** (below), and is
  **always sent**. A `LINK` without it is acknowledged and does nothing.
- **EXPAND always takes the device JID.** A source id there is acknowledged
  and ignored.
- `Select source by id` selects a source; it is not the join.
- **Outcome.** A join settles when the product reports the experience's key, or
  on `LINK_RESULT SUCCESS=true`. `SUCCESS=false` (busy) is **provisional**: the
  product retries and a success can follow, so it settles nothing; a bound
  ends the attempt as not done.

### Who can link with whom

Two products link **only when their published `multiroomTypes` share a
type**; the gateway refuses any other link (acknowledged, then nothing).

- `configuration.multiroomTypes` is a comma-separated list, in the product's
  order of preference. Entries are opaque and compared **whole and exactly**:
  `X:1` is not `X:2` (a `:` is part of the type), `beolink` is not `beoLink`.
- A product that publishes **no** `multiroomTypes` counts as `beoLink` (the
  NetworkLink products publish none, and speak only that). One that publishes
  the field **empty** has no type and links with nothing.
- **The type sent** is the first entry of the sender's list that the other
  side also lists: the leader's order for a bring-in (`EXPAND`), the joiner's
  for a join (`LINK`). `Expand` and `Link to source by id` carry no type, and
  are refused all the same when there is none to share.
- **For a join, the other side is the source being joined:** where the
  published source the experience's id names (`sources[].multiroomId`)
  publishes its own `multiroomTypes`, that list is compared; else the
  leader's; else a member's.
- **The SDK does all of it.** `createMultiroom().joinPlan` / `expandPlan` are
  `available: false` with a `reason` ("… share no multiroom type") when the
  two share none, and carry the shared type when they do;
  `commonMultiroomType(a, b)` and `isMultiroomCompatible(a, b)` answer the
  question directly. **List only targets whose plan is available**, and where
  a control is disabled, show the plan's reason.
- **The types can change while the app is open** (a driver learns which group
  of rooms a product belongs to). The app follows once the gateway announces
  its new configuration revision and the document is read again — `BliApp`
  does that — so compute plans where they are drawn (inside JSX or a memo,
  which re-run with the document); never cache a "compatible" list.

### There has to be something to join TO

Sending `LINK` to a *silent* product does nothing except
look broken — so refuse, **out loud**. A control that silently does nothing is
indistinguishable from a broken one: let the tap through and answer with a
reason.

### Two experiences, and no more

**Grounded:** the shipped multiroom panel sets `MAX_EXPERIENCES = 2` and
refuses to start a third, showing a dialog instead. That is the observed
behaviour of a panel in production use. The reasoning behind the number is not
recorded anywhere this plugin can cite — so treat 2 as *the number that panel
chose*, not as a documented hardware limit, and ask before restating a cause.

Whatever the number, the pattern is worth keeping: refuse, rather than let
somebody create a mess they then have to untangle room by room.

---

## 4. What a product is doing

```ts
isPlaying(state) === (playStateIsPlay && hasActiveSource(state))
hasActiveSource(state) === (selectedInput !== '' || multiroomOrigin !== '')
```

**Both halves are required.** The original panel's own comment calls this the
"canonical algorithm, verified from B&O device behavior" and records that
checking only `SELECTED_SOURCE_INPUT`, or only `MULTIROOM_ORIGIN`, was found
insufficient. That comment is the source; the reasoning it gives is:

- a product left on `STATE=Play` with no source selected is a stale reading;
- one with a source but stopped is paused.

Compare the play state case-insensitively: drivers publish `"Play"`, not
`"play"`.

**A joined speaker's own state cannot be trusted.** The original panel routes
"is this playing?" and "what artwork?" for a speaker through whichever
*experience-capable* product in the same group is genuinely playing, and its
own comments call that a B&O bug workaround. Grounded in that code; the exact
device behaviour behind it is not documented here.

The rule stands on its own reasoning either way: a speaker with no source of
its own has no independent reading to give, so asking the origin is the only
answer that can mean anything.

---

## 5. Volume

- `SET_VOLUME` takes `VOLUME`; `"Volume level"` takes `Level`. The second is
  not in any spec table — carry it, keyed by the verbatim wire name. **The
  SDK's façade does this for you** (from plugin 3.2.1): `renderer.volume.set`
  sends whichever of the two the resource declares, on its own scale
  (`volume.max` is 100 or 90), `volume.value` reads `VOLUME` or `volume`,
  and `power.standby` sends `STANDBY` or `Standby`. A product that declares
  neither gets nothing sent — `volume.canSet` / `power.canStandby` are false
  — and the call rejects.
- **The SDK overlays `SET_VOLUME` optimistically and cannot overlay
  `"Volume level"`** (its heuristic needs the argument name to match a declared
  state name, and no state is called `Level`). On a NetworkLink product the
  slider will otherwise snap back until the device reports. Hold the finger's
  value while the pointer is down and defer to the store on release.
- **On an `AV renderer` the range is 0–90, as the gateway declares it.**
  `Volume level`'s `Level` argument is declared `MIN=0, MAX=90` with the help
  text *"Desired speaker level as an integer from 0 to 90"*, and the `volume`
  **state** has the same range. Capping a slider at 90 for these products
  matches the product.
- **On a `RENDERER` the range is 0–100**, per the SRT specification's
  `SET_VOLUME`.
  Two different commands on two different types; do not carry one product's
  ceiling onto the other.

### Is it on? There is no power state

Neither type reports power. Infer it from `INPUT` (a RENDERER), as the
SDK's own optimistic echo and bli-mockup do: `STANDBY` reports `INPUT=""`,
`SELECT_INPUT` reports the input chosen. Empty is standby, anything else is
on, absent is not yet known. On an `AV renderer` the source state
(`sourceUniqueId`, or `sourceName`) plays that part: empty after `Standby`.

### Master volume moves rooms *relatively*

The originating product gets the absolute level it was dragged to; every joined
speaker moves by the same **delta**. The balance between rooms is somebody's
deliberate setting — flattening it to one absolute number every time the music
gets quieter destroys it.

**Record the levels everything is moving FROM once, when the gesture starts.**
Re-reading them mid-drag reads values the same drag has already moved: with an
optimistic overlay that double-counts, and without one the followers stop
following altogether.

---

## 6. Content

Who searches a provider for a RENDERER is the CONTENT_PROVIDER contract
(`srt_content_provider.md` §6, `bli-resource-types` skill), and the SDK
applies it (`references/content-routing.md`): the RENDERER itself when its
`contentProviderTypes` lists the type (that capability serves only its own
internal SOURCEs); else a **standalone** resource of type `CONTENT_PROVIDER`
whose `providerType` is the type, for every RENDERER whose SOURCEs list it in
`providerTypes`; else nobody. **Search and browse go to the CONTENT_PROVIDER;
play goes to the RENDERER.** A RENDERER's capability is **never lent** to
another RENDERER, and a standalone CONTENT_PROVIDER is never a RENDERER.
**Take the tabs from `createContentProvider(renderer).browseTabs`**; never
read `contentProviderTypes` or `providerType` yourself, never search on
another product, never show a CONTENT_PROVIDER as a device.

A NetworkLink product publishes no `contentProviderTypes` and declares only the
radio queries, so it searches radio and nothing else unless a standalone
provider of a type its SOURCEs play exists. Where a NetworkLink product is
asked to queue an id, its `ADD_ITEM` is narrower than a `RENDERER`'s:

- `PROVIDER_TYPE` `deezer`, `tidal` or `avContentServer` only; `TYPE`
  `track`, `album`, `artist` or `playlist`; `ART` and `DETAILS` are still
  required — send `""`;
- Deezer: `track` and `playlist` work. **Never queue a Deezer album or
  artist there** (the SDK refuses both);
- TIDAL: tracks work. Albums, playlists and artists are expanded track by
  track and may be cut short — never promise a complete album or artist.

The queue of a NetworkLink product can be added to and cleared, never listed,
jumped in, reordered or removed from.

**Queued or tuned is the product's to say.** A provider is queued (`ADD_ITEM`)
on a product that declares `ADD_ITEM` and publishes the provider — in
`configuration.contentProviderTypes` or a published source's `providerTypes` —
and is never radio, which is tuned (`SET_CONTENT_ID`). Ask
`createContentPlayer().canQueueProvider(provider)`; never keep a provider list in
the app. `references/content-routing.md`, "Queued or tuned".

Details, including which queries qualify a resource as a search host and how
radio differs from everything else: `references/content-routing.md`.
