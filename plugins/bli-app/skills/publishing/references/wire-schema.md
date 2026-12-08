# The wire shape of /blgwpservices.json

Optional almost everywhere, because the spec's compatibility rule is explicit:
*any missing entity is false, empty or zero according to type; any unrecognised
entity must be ignored.* The normaliser makes it total, so nothing above L2
writes `doc.areas?.[0]?.zones?.[0]`.

`✓ live` marks fields observed on a real gateway capture. Unmarked fields are
in the spec and may be absent.

---

## Document

```jsonc
{
  "version": 2,            // ✓ live
  "sn": "…",               // ✓ live   serial
  "project": "…",          // ✓ live   the installation's name
  "timestamp": 1724…,      // ✓ live
  "type": "BLI",           // ✓ live   absent ⇒ assume "BLGW"
  "typeNumber": "…",       // ✓ live
  "fwversion": "2.3.2…",   // ✓ live
  "license": "PREMIUM",    // ✓ live   absent ⇒ assume "ESSENTIAL"
  "timezone": "…",         // ✓ live   absent ⇒ assume "UTC"
  "units": { "temperature": "C" },   // ✓ live
  "port": 9100 | false,    // ✓ live
  "configurationEdition": true,      // ✓ live   absent ⇒ assume TRUE
  "macroEdition": true,    // ✓ live   absent ⇒ assume TRUE
  "nfcMacros": false,
  "zonePrompt": false,     // ✓ live
  "systemHandler": "…",    // ✓ live
  "upgradeUrl": "…",
  "image": "blob://…", "imageFile": "…", "imageHash": "…",   // ✓ live
  "location": { "centerlat": …, "centerlon": …, "radius": …, "handler": "…" },  // ✓ live
  "productGroups": [ … ],  // ✓ published; empty unless the installer made groups
  "specs": { "<id>": { commands, states, events } },   // ✗ NOT published live
  "areas": [ … ]           // ✓ live
}
```

**`specs` is absent on every real gateway seen so far.** Plan for its absence:
argument names come from built-in SRT knowledge, and a vendor command arrives
undescribed.

---

## Area → Zone → Resource

```jsonc
{ "id": 1, "name": "Ground floor", "imageFile": "…",
  "zones": [
    { "id": 11, "name": "Living Room",
      "icon": "living",                 // a NAME, not a file
      "special": false,                 // the "global" zone
      "unassignedResourcesContainer": false,
      "image": "blob://living.jpg", "imageFile": "…", "imageHash": "…",
      "resources": [ … ],
      "systems": [ … ] } ] }
```

`special` marks the global zone; `unassignedResourcesContainer` marks the
holding pen for resources nobody placed. On a real box, discovered products
frequently sit in *unassigned resources* — render the zone name honestly rather
than hiding them.

```jsonc
{
  "id": 2706,
  "type": "RENDERER",                   // the ADDRESS segment; SRT type
  "name": "Beovision Theatre-35554298",
  "hide": false,
  "spec": "210204",                     // key into `specs`, usually unusable
  "capabilities": ["POWER","VOLUME","PLAYER","MULTIROOM","CONTENT_PROVIDER", …],
  "configuration": {                    // free-form, and where the truth is
    "multiroomId": "3100.1200618.35554298@products.bang-olufsen.com",
    "multiroomTypes": "beoLink",        // CSV, in preference order: links only with a product sharing one
    "contentProviderTypes": "deezer,beoCloud:netRadio,tidal",   // CSV: providers it searches; tabs: browseTabs, never this
    "icon": "BEOSOUND_THEATRE",
    "hipAddress": "global/Zona1/RENDERER/Beovision Theatre-35554298"
  },
  "states":  ["VOLUME","STATE","MULTIROOM_ORIGIN","SELECTED_SOURCE_INPUT", …],
  "commands":["SET_VOLUME","PLAY","LINK","SELECT_INPUT", …],   // bare names, or objects
  "queries": ["SEARCH","BROWSE","LIST_PLAYQUEUE_ITEMS","SEARCH_RADIO_STATIONS", …],
  "sources": [ … ],
  "hints": { "confirm": false, "compact": false, "cam": false,   // usually only the true ones; see SKILL §6
             "onShadeView": false, "onDimmerView": false,
             "onThermostatView": false, "onScenesView": false,
             "notOnScenesView": false },
  "systemAddress": "…", "sn": "…", "timer": false, "user": false,
  "playQueueCapabilities": "…", "rtspSupport": false, "forcedAddress": "…"
}
```

A `commands` entry is **either a bare string or an object**:

```jsonc
{ "name": "Watch TV",
  "cmds": [ "Beo4 command?Command=TV&Destination selector=Video_source",
            { "delay": 1500 },
            "SELECT_INPUT?INPUT=hdmi1" ] }
```

Those step strings are **pre-joined and NOT percent-encoded** — real ones carry
raw spaces in both the command name and a parameter name. HIP delimits a
request type from its argument with a space, so such a string can never be
concatenated onto a resource path. Parse it, then re-encode. `{ "delay": ms }`
is a **device timing requirement**, not a synchronisation sleep; honour it
verbatim.

---

## Source (this is `inputConnections`)

Two forms, and a document contains both.

```jsonc
// RENDERER form
{ "name": "Line-In",
  "input": "lineIn",                    // what SELECTED_SOURCE_INPUT reports
  "localInput": "lineIn",
  "source": "global/Zona1/RENDERER/…",  // the resource that HANDLES it
  "volumeHandler": "global/Zona1/RENDERER/…",
  "capabilities": ["PLAYER","MULTIROOM","NAVIGATION"],
  "multiroomId": "linein:3100.1200618.35554298@products.bang-olufsen.com",
  "multiroomTypes": "beoLink",
  "hidden": false,
  "providerTypes": ["beoCloud:netRadio"],
  "channels": [ { "name": "…", "selectSEQ": { "cmds": [ … ] }, "selectDigits": "12", "icon": "…" } ] }

// AV renderer form — the whole command is published
{ "name": "Spotify",
  "sourceId": "spotify:6667.1666711.30514132@products.bang-olufsen.com",
  "select": { "cmds": ["Select source by id?sourceUniqueId=spotify:6667…@products.bang-olufsen.com"] },
  "sourceType": "SPOTIFY", "code": "SPOTIFY (BeoRemote One)", "uiType": "0.0",
  "format": "F20", "networkBit": false }
```

Three strings that are **not** interchangeable, and confusing them is the
classic bug:

| field | example | use it for |
|---|---|---|
| `name` | `Line-In` | showing a person |
| `input` | `lineIn`, `tv://mainTv/com.disney.disneyplus-prod` | matching `SELECTED_SOURCE_INPUT`, and `SELECT_INPUT`'s argument |
| `multiroomId` / `sourceId` | `linein:3100…@…` | telling another product what to join |

Note the prefix `linein` is **not** the input `lineIn`, and every television
app on a Mozart product shares the one prefix `tv`. The prefix is not derivable
— read it.

### Content providers

A SOURCE's `providerTypes` (what it plays), a RENDERER's
`contentProviderTypes` (what it searches) and a standalone `CONTENT_PROVIDER`
resource's `configuration.providerType` (the one type it searches, for every
RENDERER whose visible SOURCEs play it) decide who searches what. The SDK
applies the rule, zones and `hidden` SOURCEs included: take the tabs from
`createContentProvider(renderer).browseTabs`,
never from these fields. Search and browse go to the tab's host, play to the
RENDERER, and a `CONTENT_PROVIDER` is never shown as a device.

`select.cmds` on the AV renderer form is the *entire* command including its
argument name. That is how a panel can learn the vendor dialect without
hard-coding it.

---

## System

```jsonc
{ "id": 1, "name": "…", "commands": [ … ], "states": [ … ], "events": [ … ],
  "editable": false,            // absent ⇒ FALSE
  "editableResources": false,
  "spec": "…" }
```

## Product group

```jsonc
{ "id": 1,
  "master": "Ground floor/Living Room/RENDERER/Main",
  "slaves": ["Ground floor/Living Room/RENDERER/Rear"] }
```

hipAddress strings, not ids; `slaves` are direct followers. This is the
model API's `rendererGroupNodes`. Configuration, not live state: it changes
with the revision. A follower stays a resource of its own — by default show
the master and hide the followers, except one playing its own thing. See
`product-groups.md`.

## Spec (when present)

```jsonc
{ "commands": [ { "name": "SET_VOLUME",
                  "parameters": [ { "name": "VOLUME", "type": "int",
                                    "min": 0, "max": 100, "defaultValue": 20,
                                    "label": "…", "help": "…", "unit": "C",
                                    "values": ["a","b"] | {"a":"A"},
                                    "regex": "…", "maxLength": 32,
                                    "readOnly": false } ] } ],
  "states": [ { "name": "VOLUME", "type": "int" } ],
  "events": [ … ] }
```

Parameter `type` is one of `string int float temperature enum select bool
color reference`; anything else normalises to `unknown`, which is honest and
still renderable.
