# RENDERER, from the spec

Sourced from the SRT specification's renderer chapter — *"Renderer related
resources spec."*, first drafted 2019, last revision 2025-11-03 (HOME_SCENE).
That specification is authoritative; this file is a panel-facing extract, and
where the two disagree it wins. The plugin carries the current SRT
specification (`bli-app:resources` → `references/srt-spec.json`, read
with `scripts/srt.mjs`).

The legacy **`AV renderer`** type is **not in that chapter at all**. It is a
section of the general resources specification (*"BLGW Resources"*, 2014) —
see `legacy-av-renderer.md`. There is no dedicated AV renderer document.

---

## Resource types the current spec defines

Exactly three:

| type | what it is | mandatory capabilities |
|---|---|---|
| **RENDERER** | renders content from different sources — a TV, a speaker | POWER, INPUT, VOLUME |
| **SOURCE** | sends content *to* a renderer — TV channels, a set-top box | POWER |
| **MATRIX** | an external-source hub with `INPUT`, for source stacking (models N×1) | POWER, INPUT |

RENDERER's **optional** capabilities: CHANNEL, PLAYER, CONTENT, APPLICATION,
NAVIGATION, CUSTOM_COMMAND, PLAYQUEUE, MULTIROOM.

RENDERER configuration: `icon`, a product-icon string constant. **UIs must at
least handle `GENERIC_AUDIO` and `GENERIC_VIDEO`.**

---

## Capabilities, with what is mandatory

`(O)` marks what the spec calls optional. Everything else in a capability is
required *of a resource that claims that capability*.

### POWER
- states: `ONLINE` (boolean) (O)
- commands: `TURN_ON`, `STANDBY`, `REBOOT` (O)

### INPUT
- states: `INPUT` — **an address string**
- commands: `SELECT_INPUT (INPUT: address)`
- queries: `LIST_INPUTS` → `{ inputs: [{ address, name, capabilities, hidden,
  multiroomTypes, multiroomId, providerTypes }] }`
  (`multiroom*` only when the handler does MULTIROOM; `providerTypes` only when
  it does CONTENT)

### VOLUME — read this one twice

- states: `VOLUME` (0–100) **(O)**, `MUTE` (boolean) **(O)**
- commands: `VOLUME_UP`, `VOLUME_DOWN` — **mandatory**;
  `SET_VOLUME (VOLUME: 0–100)` **(O)**, `SET_MUTE (MUTE: boolean)` **(O)**

**The step commands are the mandatory pair; the absolute setter is optional.**
A panel that offers only a slider is broken on a product that does only steps —
and a product may have no `VOLUME` state at all, so there may be nothing to
draw a slider *from*. Offer `VOLUME_UP`/`VOLUME_DOWN` when `SET_VOLUME` is not
declared, and do not assume a readable level.

### PLAYER
- states: `NOW_PLAYING` (string), `NOW_PLAYING_DETAILS` (O),
  `NOW_PLAYING_ART` (O, a URL), `MODE`, `STATE` (O, enum — *at least*
  `Play`, `Pause`, `Stop`, `None`)
- commands: `PLAY` `PAUSE` `STOP` `NEXT` `PREV`, `SEEK` (O), `SET_MODE`,
  `WIND` (O), `REWIND` (O)

`NOW_PLAYING_DETAILS` is `key1:val1;key2:val2;…`, and **these four characters
are URL-encoded inside keys and values** — in `NOW_PLAYING` too:

| char | code |
|---|---|
| `:` | `%3A` |
| `&` | `%26` |
| `=` | `%3D` |
| `;` | `%3B` |

So decode after splitting, never before. (The SDK's `parseDetails` does.)

### CHANNEL
- states: `CURRENT_CHANNEL` (address) (O)
- commands: `CHANNEL_UP`, `CHANNEL_DOWN`, `SEND_DIGIT (DIGIT: 0–9)`,
  `SELECT_CHANNEL (CHANNEL: address)` (O)
- queries: `LIST_CHANNELS` (O) → `{ channels: [{ name, icon, address }] }`

### CONTENT
- states: `CONTENT_ID`, `PROVIDER_TYPE`
- commands: `SET_CONTENT_ID (ID, PROVIDER_TYPE)`,
  `SET_CONTENT (ID, PROVIDER_TYPE, TYPE, ART, DETAILS)`
- queries: `LIST_PROVIDER_TYPES` → `{ providerTypes: [...] }`

Provider types the spec names: `beoCloud:netRadio`, `tuneIn`, `uri`, `deezer`,
`upnp` / `dlna`, `upnp:contentDirectory`, `kh:contentServer`.

Two composite id formats worth knowing:
- **`upnp:contentDirectory`** → `$CONTENT-ID@$CONTENT-DIRECTORY-URL`, because
  some UPnP renderers need the URI *metadata*, not just the URI.
- **`kh:contentServer`** → `$CONTENT-TYPE:$FILE-TYPE@CONTENT-ID`, where
  content-type is `file` or `tag` and file-type is `audio` or `video`
  (`tag:video@hollywood`).

### PLAYQUEUE
**A resource with PLAYQUEUE *must* also implement CONTENT.**

- states: `PLAYQUEUE_INDEX` (0-based position of the playing item, `-1`
  unknown or past the end), `PLAYQUEUE_VERSION` (opaque; changes when the
  contents change), `REPEAT` (O, enum None/Current/All), `SHUFFLE` (O)
- commands: `ADD_ITEM (ID, PROVIDER_TYPE, TYPE, PLAY_NOW, ART, DETAILS)`,
  `REMOVE_ITEM (INDEX)`, `MOVE_ITEM (FROM, TO)`, `SET_INDEX (INDEX)`,
  **`CLEAR`**, `SET_SHUFFLE` (O), `SET_REPEAT` (O, enum None/Current/All)
- queries: `LIST_PLAYQUEUE_ITEMS (OFFSET, COUNT)` → `{ version, total, offset,
  items: [{ type, providerType, id, name?, art?, duration?, album?, artist? }] }`,
  **in playqueue order**. Item type is one of `track`, `album`, `playlist`.
  Observed: **never send `COUNT`** (the query fails with `e CMD`; ask for the
  whole queue and page locally), `OFFSET` is optional, an empty queue answers
  `"items": {}` (an object), a B&O product lists every entry as `track` with
  no `duration`, `id` is the product's queue-entry id (never a content id),
  and fields it does not know are absent.

### MULTIROOM
- configuration: `multiroomId` (opaque, not editable), `multiroomTypes` (list,
  not editable) — **both** are required for the resource to be offered as a
  `LINK`/`EXPAND` target, and two resources link only when their
  `multiroomTypes` share an entry (SKILL.md, "Who can link with whom")
- states: `MULTIROOM_ORIGIN` (opaque, the origin of the experience),
  `MULTIROOM_TYPE`
- commands: `LINK (MULTIROOM_ID, MULTIROOM_TYPE)`, `UNLINK`,
  `JOIN` (O) — *"join to a playing experience without defining which"*,
  `EXPAND (MULTIROOM_ID, MULTIROOM_TYPE)` (O)
- events: `LINK_RESULT (MULTIROOM_ID, MULTIROOM_TYPE, SUCCESS, MESSAGE)` (O)

**The well-known multiroom type is `beoLink`, and the spec defines it as
covering "B&O AV renderer *and* RENDERER resources"** — the one place the
current spec acknowledges the legacy type, and the reason one panel can link
across both.

`LINK_RESULT` is how a link reports success or failure with a message. The SDK
uses it as the confirm-event for `LINK`.

### APPLICATION
- commands: `LAUNCH (APPLICATION: string)`
- queries: `LIST_APPLICATIONS` → `{ applications: [{ name, icon, address }] }`

### NAVIGATION
- commands: `UP DOWN LEFT RIGHT ENTER RETURN EXIT RED GREEN YELLOW BLUE`

### CUSTOM_COMMAND
- commands: `CUSTOM_COMMAND (COMMAND: string)`
- queries: `LIST_CUSTOM_COMMANDS` → `{ customCommands: [name, …] }`

### HOME_SCENE
- events: `HOME_SCENE_FIRED (SCENE)`, `HOME_SCENE_KEY_PRESSED (SCENE, KEY)`,
  `HOME_SCENE_KEY_RELEASED (SCENE, KEY)`
- configuration: `homeScenesAutomatic` (boolean),
  `homeScenesConfiguration` (**transient** JSON string; structure varies by
  resource type). Scenes come **in presentation order**, and the BLI rebuilds
  the configuration on synchronise when `homeScenesAutomatic`.

---

## The BLI adds things no driver implements

Worth knowing, because they look like driver features and are not.

**Built-in states.** `SELECTED_SOURCE` is **the address of the selected
source**; `SELECTED_SOURCE_INPUT` is **the input address on the resource that
contains it**. Both are maintained by the BLI for every resource.

This is the spec's own wording, and it settles the point: `SELECTED_SOURCE` is
an *address*. Never put it on a face.

**Built-in commands.** Source selection normally needs several commands (turn
on the renderer and the source, select inputs). The BLI collapses that into one
command executable on the renderer:

- `SYNCHRONIZED_SOURCE_SELECTION` — with `SOURCE` (the final source address)
  and `INPUT` (the input address on the resource that contains it)
- `SYNCHRONIZED_APPLICATION_LAUNCH` — the same, plus `APPLICATION`

The spec gives the invocation two different ways — as `SELECT?…` /
`START?…` (§Publish) and with the synchronized name as a parameter (§Built in
commands) — so **check what the resource actually declares** before using
either. The live capture examined declares `SYNCHRONIZED_SOURCE_SELECTION` as a
command name on a RENDERER.

Where this matters: a panel that only sends `SELECT_INPUT` selects the input
but does not turn on the source behind it. If the synchronized command is
declared, prefer it.

---

## Where the SDK and the spec disagree

Found by reading both. Each is a real conflict, not a wording difference:

| | spec | SDK / observed |
|---|---|---|
| `SEEK` argument | `POSITION`, a **string** `h:mm:ss` | `TIME`, an **int** of seconds (the SDK's façade and built-in argument table) |
| provider types | the current spec lists `tidal` (and `kh:contentServer`) | the SDK queues `avContentServer`; a live gateway publishes `tidal` in `contentProviderTypes` |
| `SET_CONTENT`, `CLEAR`, `LIST_PROVIDER_TYPES` | defined in the spec | no façade method in the SDK |

**Do not silently pick a side.** For `SEEK`, check what the product declares
and what it accepts before sending either shape, and report the conflict
rather than encoding a guess. The likeliest reading is that the document holds
the contract and the SDK has drifted — but this plugin has not confirmed which
the gateway accepts, so it does not claim to know.

### One thing that looks like a conflict and is not

`CONTENT` and `CONTENT_PROVIDER` are **different things**, and the SDK is right
to use both:

- **`CONTENT`** is a *capability* of a RENDERER or SOURCE (the spec) —
  `SET_CONTENT_ID`, `CONTENT_ID`, provider types.
- **`CONTENT_PROVIDER`** is a *resource type* of its own
  (the general resources specification, "New AV renderer types"), which
  "presents the necessary API to perform different content queries" —
  `SEARCH` and `BROWSE`. The spec notes such resources **may not be present**
  on a gateway. Observed on a B&O RENDERER: `BROWSE` on TIDAL with no `id`
  returns the user's **favourites** of that `type`, not a list of categories;
  `album:<n>` and `playlist:<uuid>` open to their tracks, `artist:<n>` to the
  artist's **albums**.

Which is why a panel looking for what can be searched must scan **every
resource**, not just the renderers: a NAS library is often a `CONTENT_PROVIDER`
resource sitting beside them.
