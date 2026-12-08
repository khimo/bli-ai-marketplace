---
name: resources
description: What a BLI resource is from a panel's point of view — the Standard Resource Types, what is mandatory versus optional on each, how to tell a standard command from a vendor extension, and how to render a type the panel has never heard of. Use when deciding what controls a card should show, when a driver publishes something not in the spec, when a state or command name is unfamiliar, or when adding support for a new resource family.
---

# Resources, from a panel's side

A resource is `area / zone / TYPE / name`, and its **TYPE is a Standard
Resource Type (SRT)** — a contract the gateway and every driver agree on. A
panel's job is to turn that contract into something a person can use, without
hiding anything it does not understand.

For the **full SRT contract** — every state, command, event, query, argument
domain and mandatory/optional marking — read the specification this plugin
carries, `references/srt-spec.json`, one card at a time:

(`${CLAUDE_PLUGIN_ROOT}` is this plugin's root, two directories above this
file. In Codex it is not set: put the absolute path in its place.)

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs            # every type and capability
node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs THERMOSTAT_1SP
node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs RENDERER   # composition first, then the older single card
node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs VOLUME     # one capability
node ${CLAUDE_PLUGIN_ROOT}/scripts/srt.mjs --about    # which spec revision
```

It is the gateway team's machine-readable spec, grounded in firmware and
production drivers, and **it is the single point of truth**: where any other
file in this plugin disagrees with it, the spec wins and the other file is the
bug. Level codes: `M` mandatory, `O` optional, `L` legacy; a `_` prefix marks
a non-standard name. This skill does not duplicate it. What is here is the *panel-facing* view: which façade you
get, what to draw, and what to do with the parts no spec covers.

Verified against the SDK's own façades. The per-type accessor list is
in `bli-app:sdk` → `references/facades.md`.

| reference | read it when |
|---|---|
| `references/srt-catalogue.md` | you need the wire names, the built-in argument table, or what the SDK's façades actually send |
| `references/cameras.md` | anything with a camera — snapshot vs MJPEG vs HLS, substreams, PTZ, and the two paths the CSP allows |
| `references/play-queue.md` | a queue view, "play this", a music or radio browser: which products have a queue, reading and refreshing it, every command with what confirms it, `ADD_ITEM`'s arguments, browse and search, the NetworkLink limits, the primitive for each — built visual first |

---

## 1. Three tiers, and everything lands in one of them

| tier | what | where it goes |
|---|---|---|
| **mandatory** | what the SRT says every resource of this type has | a fixed position on the card. A person learns the layout once |
| **optional capability** | declared by *this* resource, defined by the SRT | promoted onto the face when the current state makes it the point; otherwise the detail sheet |
| **extension** | not in any spec — a driver invented it | the generic surface, always reachable |

**Nothing is ever dropped to make room.** If it does not fit the face it is in
the sheet; if the sheet has no vocabulary for it, it is in the generic
surface. That last branch is the contract, not a placeholder — a type the panel
has never heard of still shows every declared state and runs every declared
command, the day the driver ships.

---

## 2. Telling standard from extension, at runtime

Three signals, in order of reliability:

1. **A leading underscore is a vendor extension.** `_TURBO`, `_SPEAKER_GROUP`,
   `_BATTERY STATE`, `_SET_LISTENING_POSITION`. The SDK's `isCustomValue()`
   applies the same rule to *values*: an enum value starting `_` is a driver's
   own, and passes through unchanged.
2. **`capabilities` names the optional SRT parts** it implements —
   `PLAYER`, `MULTIROOM`, `CHANNEL`, `NAVIGATION`, `CONTENT_PROVIDER`,
   `BEOCLOUD:NETRADIO`. Matched case-insensitively, because the same concept is
   spelled differently as a capability and as a provider type.
3. **`queries` is the most reliable of the three** for content: it lists the
   data queries this resource actually answers. A live NetworkLink product
   carries no `CONTENT_PROVIDER` capability and answers the radio queries
   perfectly well, so gating on capability alone reports "nothing to browse"
   for a product that browses fine.

**Never infer from the type name.** A driver's own label for a product ("B&O
Product") never reaches the address; and two products of the same SRT can
declare entirely different subsets.

The sharpest case is **`RENDERER` vs `AV renderer`**, which are *two different
types*, not two flavours of one — different state names, command names,
argument names and ranges. `RENDERER` is the current standard for every
product and has a real specification; `AV renderer` is legacy, exists for B&O
**NetworkLink** products only. There is no published specification for it and
gateways publish no `specs` table, so its command and state names, argument
names and ranges are the gateway's declarations collected in
`bli-app:renderers` — use those tables, never `RENDERER`'s.

---

## 3. Two naming conventions, both standard

This surprises everyone once:

- **The RENDERER family uses UNDERSCORES** — `SET_VOLUME`, `SELECT_INPUT`,
  `SET_CONTENT_ID`, `ADD_ITEM`, `MOVE_ITEM`, `PLAYQUEUE_VERSION`.
- **Every other SRT uses SPACES** — `SET SETPOINT`, `SET COLOR TEMPERATURE`,
  `SET TILT`, `PAN LEFT`, `TRIGGER ALARM`, `SET FAN SPEED`, `HEAT SP`.

Arguments split the same way: `VOLUME`, `INPUT`, `PROVIDER_TYPE` against
`LEVEL`, `VALUE`, `NUM`, `COLOR TEMPERATURE`.

**Carry every name verbatim.** There is no rule that derives one convention
from the other, casing is inconsistent even inside a single driver (commands
UPPERCASE, `SEARCH` lowercase, `LIST_PLAYQUEUE_ITEMS` UPPERCASE again), and
normalising silently breaks whichever convention you did not pick.

Per-type states, commands and gates: `references/srt-catalogue.md`.

---

## 4. A wire name is never a label

`_TURBO` is "Turbo". `SET DURATION` is "Set duration". `SP` is "setpoint".
Route every user-visible string through one humanising function, preserve
acronyms, and keep the raw name for the wire and for the technical view.

Every card with a humanised label deserves a test asserting **both halves**:
the humanised text is what you click, the raw name is what is sent.

Three things that are *not* labels and get mistaken for them:

- **`SELECTED_SOURCE`** — the address of the resource that *handles* the
  source (`global/Derecha/RENDERER/Beosound 2`).
- **`INPUT`** — an input address (`tv://mainTv/com.disney.disneyplus-prod`).
- **`hipAddress`, `spec`, `sn`, `hash`** in `configuration` — plumbing.

Name a source by matching `SELECTED_SOURCE_INPUT` against the published
`sources[].input` and using that source's `name`.

---

## 5. A declared command is not automatically a control

**Some commands exist for whoever programmed the system, not for whoever uses
it.** Publishing a command says the gateway will accept it; it does not say a
person on a wall panel should be offered it.

The worked example is `MACRO`: every macro declares `FIRE`, `COLLAPSE` and
`CANCEL`. `FIRE` is the scene — the entire point of the resource. The other two
act on a run already in flight: execution-engine semantics that mean something
while you are building the macro and nothing while you are standing in the
room.

The same judgement has been made three other times, always the same shape: PTZ
is withheld once the camera draws its pad, `MUTE`/`UNMUTE` once the renderer
draws its toggle, and the TV nav keys once the remote draws them.

So, when a type declares more than it should show:

- **name the exceptions in one list, in the card that owns the type**, beside
  the verbs it *does* use. Match the exact name, never a prefix;
- **withheld is not dropped** — keep them in the detail sheet and count them
  toward the overflow, so the `[…]` says they are there;
- **never suppress the only way to do something.** Check what remains first:
  suppressing `MUTE`/`UNMUTE` as "duplicates" leaves a product that declares no
  `SET_MUTE` unable to mute at all.

And the converse: **a control whose command is not declared is disabled**, not
hopeful. `e OK c <msg> 0` is zero executions — a failure that looks like
success.

---

## 6. Think about the device, not the driver

A shade has a **position**, not a `LEVEL`. A scene is **run**, not `PRESS`ed. A
GPIO whose `deviceClass` is `door` is a **door** — a glyph that changes when it
opens, the word "Closed", and one button that says "Open" — not a bit with a
toggle.

The SDK gives you the raw material, and each of these reads something the
document actually publishes:

| accessor | reads |
|---|---|
| `gpio.deviceClass` | `configuration.class` ?? `.classes` — e.g. `"door"` |
| `dimmer.isSwitch` | `configuration.nonDimmable === true` — a relay, draw it as one |
| `dimmer.levelMin` / `levelMax` | the resource's configured range |
| `button.needsConfirmation` | the `confirm` hint (on any resource: `resource.hints.confirm`; follow every hint — `bli-app:publishing` §6) |
| `macro.isTimer` / `isUserMacro` | `raw.timer` / `raw.user` (absent ⇒ `true`) |
| `camera.supportsSubstream` / `supportsRtsp` | `raw.rtspSubstreamSupport` / `raw.rtspSupport` |
| `thermostat.modes` | the declared enum values of `MODE` |

---

## 7. Adding a family

1. Read what the real document declares for it — not the spec, the document.
   Two products of the same type often differ.
2. Decide the **one** state a person walks up to read and the **one** action
   they came to perform. That is the face.
3. Everything else the SRT defines goes in the sheet, drawn by a purpose-built
   control per capability.
4. The generic surface stays, always, as the last section.
5. Add the type to the dispatcher **above** the generic branch — never in place
   of it.
