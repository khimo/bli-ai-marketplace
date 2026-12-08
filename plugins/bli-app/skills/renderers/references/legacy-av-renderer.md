# `AV renderer` — the legacy type, as the gateway declares it

**There is no AV renderer specification document.** The general resources
specification's `AV renderer type` section lists the command *names* and
explicitly declines to fix their arguments:

> The commands `Cinema mode`, `Picture mode`, `Recall profile`, `Save profile`,
> `Select channel`, `Select source`, `Sound mode`, `Speaker group` and `Stand
> position` are (among others) **BNR Protocol based and the option list of
> commands attributes are "Product Dependent"**.

Real gateways publish no `specs` table either, so a command reaches a panel as
a bare name. Everything below is **what the gateway declares for this type** —
state names, command names, argument names, types and ranges. Use these
tables and the names the resource declares; never infer a name from
`RENDERER`.

---

## 1. What it is

**`AV renderer` is the SRT for B&O NetworkLink products, and nothing else.**
`RENDERER` is the current standard for everything else.

The gateway handles **two** kinds of B&O legacy resource — **MasterLink** equipment (BeoSound 4, BeoSystem 3) and
**NetworkLink** equipment (the V1) — and they are addressed differently.
A NetworkLink product's `address` field holds its **serial number**, which
never changes. (MasterLink products carry a factory device number plus a
dynamically negotiated node number.)

The gateway names the system `BeoLink`.

---

## 2. States — and why the casing is inconsistent

The states the gateway declares:

| state | published name | type |
|---|---|---|
| `ONLINE` | `online` | bool |
| `VOLUME` | `volume` | int **0–90** |
| `MUTE` | `mute` | bool |
| `STATE` | `state` | enum |
| `SOURCE_NAME` | `sourceName` | string |
| `SOURCE_UNIQUE_ID` | `sourceUniqueId` | string |
| `NOW_PLAYING` | `nowPlaying` | string |
| `NOW_PLAYING_DETAILS` | `nowPlayingDetails` | string |
| `NOW_PLAYING_ART` | **`NOW_PLAYING_ART`** | string |
| `CONTENT_ID` | **`CONTENT_ID`** | string |
| `PROVIDER_TYPE` | **`PROVIDER_TYPE`** | string |
| `REPEAT` | **`REPEAT`** | enum |
| `SHUFFLE` | **`SHUFFLE`** | bool |

**The split is not random.** The original BNR-era states are camelCase; the
ones added later, when the SRT vocabulary already existed, are UPPERCASE. A
capture from a live gateway matches this exactly — which is why a panel must
resolve state names from what is *declared* and must never apply a case rule.

`PROVIDER_TYPE` exists for this type but was **not** published by the three
AV renderers in the capture examined. Do not assume it is there.

`state` values are `NONE`, `STOP`, `PAUSE`, `PLAY`, `WIND`, `REWIND`. Compare
case-insensitively — the SDK does.

---

## 3. Volume: the range is 0–90

The command `Volume level` takes one argument, `Level`: an integer, `MIN=0`,
`MAX=90`, default 0, help text *"Desired speaker level as an integer from 0
to 90"*. The `volume` **state** has the same range (*"Speaker volume
(absolute value from 0 to 90)"*).

Three things follow:

1. **`Volume level` takes `Level`.** Not a convention borrowed from a panel —
   the gateway's own declaration.
2. **The range is 0–90**, on both the command and the state. A panel capping
   its slider at 90 for these products is matching the product, not applying
   taste. (The SRT's `SET_VOLUME` is 0–100; that is a *different* command on a
   *different* type.)
3. There is no `specs` table on a real gateway, so none of this reaches a panel
   over the wire. It has to be carried.

The volume group also has:

| command | notes |
|---|---|
| `Volume adjust` | mute / step up / step down of **this product** |
| `Master volume level` | absolute level of **all joined devices** |
| `Master volume adjust` | step / mute of **all joined devices** |
| `Picture Mute` | picture, not sound |

`Volume adjust` goes straight to the product, with `MUTE`, `STEP_UP` and
`STEP_DOWN` actions.

---

## 4. Multiroom: the join commands, and their real arguments

The join commands and their arguments, as the gateway declares them:

| command | argument(s) |
|---|---|
| `Select source by id` | `sourceUniqueId` |
| **`Link to source by id`** | **`sourceUniqueId`** — the *same* argument |
| `Select channel on source by id` | `sourceUniqueId`, `Channel` |
| `Expand` | `multiroomId` |
| `Select source` | `Origin`, `Source Type`, `Connector` |
| `Select channel` | `Source Type`, `Connector`, `Channel` |

`Link to source by id` takes `sourceUniqueId`, the same argument as `Select
source by id`. Both end on the given source id; `Link to source by id` does
nothing when the product is already on a source of the same origin, `Select
source by id` only when exactly that id is selected. The join is `Link to
source by id`; `Select source by id` is how a product selects one of its own
published sources. What decides which experience is joined is **which source
id** you send.

**Join with `Link to source by id{sourceUniqueId}`**, sent with the
experience's source id unchanged: a join is a link to the experience the
person chose. A product that does not declare it cannot be joined (the SDK's
`joinPlan` says why). **Bring a product in with `Expand{multiroomId}`**, the
target's device JID. Such a product publishes no JID of its own; it is the
one its `sources[].sourceId` all carry.

### Why a panel cannot resolve these options

The gateway's option list for these arguments comes from the **model API**
(a `model://…/multiroomLinks` query). A `model://` query is exactly what an installed panel may not reach. So the
*values* for these arguments never arrive through publishing — which is why a
panel derives them from `sources[].multiroomId` / `sourceId` and live
`sourceUniqueId` instead. The gap is structural, not an oversight.

---

## 5. Content and the play queue

These carry **SRT-style UPPERCASE** names — the same as a RENDERER:

```
SET_CONTENT_ID   ID, PROVIDER_TYPE
ADD_ITEM         ID, PROVIDER_TYPE, TYPE, PLAY_NOW, ART, DETAILS
SET_REPEAT       REPEAT
SET_SHUFFLE      SHUFFLE
```

**Same names, narrower contract.** Code written for a RENDERER's queue does
not work unchanged here:

- **The queue can be added to and cleared, nothing else.** It cannot be
  listed, jumped in, reordered or removed from: no `LIST_PLAYQUEUE_ITEMS`,
  `SET_INDEX`, `REMOVE_ITEM`, `MOVE_ITEM` or `CLEAR`, and no
  `PLAYQUEUE_INDEX` or `PLAYQUEUE_VERSION`. Clearing is `Playqueue clean`.
- **`ADD_ITEM`**: `PROVIDER_TYPE` `deezer`, `tidal` or `avContentServer` only
  (`uri`, `dlna` and `upnp:contentDirectory` execute nothing); `TYPE`
  `track`, `album`, `artist` or `playlist`. All six arguments are still
  required — send `ART` and `DETAILS` as `""`; this type does not use
  `DETAILS`.
  - Deezer: `track` and `playlist` work. **Never queue a Deezer album here**
    (the result is unknown).
  - TIDAL: tracks work. Albums and playlists are expanded track by track by
    the gateway and may be cut short — never promise a complete album. **Never
    queue a TIDAL artist here.**
- **The only browsing it offers is radio** (the three queries below). TIDAL
  and Deezer search must run on a RENDERER that answers it; the ids it returns
  are then queued here within the limits above.

The **legacy** playqueue commands sit beside them with spaced, Title-case
arguments:

| command | arguments |
|---|---|
| `Playqueue add Deezer playlist` | `Playlist id`, `Play now` |
| `Playqueue add TuneIn station` | `Station id`, `Name`, `Play now` |
| `Playqueue add URL` | `URL`, `Cover`, `Play now` |
| `Playqueue add user asset` | `Asset`, `Play now` |
| `Playqueue clean` | — |

Both families of naming exist **on the same resource**. This is the concrete
reason behind "carry parameter names verbatim": there is no rule to derive one
from the other, because they were added at different times.

---

## 6. The rest of the command surface

The other commands the gateway declares for this type:

| group | commands |
|---|---|
| power | `Standby`, `All standby` (command **and** event), `Reboot` |
| navigation | `Legacy Home Control` |
| other / IR | `Beo4 command`, `Beo4 advanced command`, `BeoRemote One command`, `BeoRemote One Source Selection`, `Send command`, `Send digit` |
| channel | `Channel selection`, `Select channel` |
| product | `Cinema mode`, `Picture mode`, `Picture Format`, `Sound mode`, `Speaker group`, `Stand position`, `Motorized speaker preset`, `Recall profile`, `Save profile` |

IR argument names: `Command`, `Source`, `Unit`,
`Network source`, `Destination selector`, `Secondary source`, `Link`, `Volume`.

Events: `All standby`, `Light`, `Control`, `Credential changed`, with arguments
`Command` and `Action` (`Press` / `Continue` / `Key release`).

HOME_SCENE events — `HOME_SCENE_FIRED`, `HOME_SCENE_KEY_PRESSED`,
`HOME_SCENE_KEY_RELEASED`, with `SCENE` and `KEY` — plus the configuration
`homeScenesAutomatic` / `homeScenesConfiguration`.

Queries: `SEARCH_RADIO_STATIONS`, `LIST_RADIO_FAVORITES`, `GET_RADIO_METADATA`
— exactly the three a live capture shows.

**No transport commands.** The gateway declares no `play`, `pause`, `next` or
`prev` for this type; playback is driven by selecting a source and by the BNR
progress state. A panel must disable the transport rather than guess a
spelling — see `dialect-tables.md`, where the lowercase candidates are marked
as coming from a panel and never observed.

---

## 7. What a live product publishes

Three `AV renderer` resources in a captured `/blgwpservices.json`, all
identical in shape:

```
capabilities  ["HOME_SCENE", "MULTIROOM"]
states        CONTENT_ID  NOW_PLAYING_ART  REPEAT  SHUFFLE
              mute  nowPlaying  nowPlayingDetails  online
              sourceName  sourceUniqueId  state  volume
queries       GET_RADIO_METADATA  LIST_RADIO_FAVORITES  SEARCH_RADIO_STATIONS
configuration icon, hash, hipAddress          ← no multiroomId
sources[]     name, sourceId, sourceType, code, format, uiType,
              select: { cmds: ["Select source by id?sourceUniqueId=…"] }
```

Consequences for a panel:

1. **`sourceUniqueId` is this family's `MULTIROOM_ORIGIN`** — same content,
   `[sourceId:]productJid@domain`, different name.
2. **No `multiroomId` in `configuration`.** The product's own id is on every
   one of its sources, as `sourceId`.
3. **The published `sources[].select.cmds` carries the whole command including
   its argument name**, so the dialect can be read off the document rather than
   hard-coded.
4. `MULTIROOM` is declared; `CONTENT_PROVIDER` is not — but the radio queries
   are, which is why content support must be gated on declared **queries**, not
   on capabilities.
