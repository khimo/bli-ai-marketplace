# Typed façades

A façade is a convenience over `GenericResource`, never a gate in front of it.
Optional capabilities are **optional sub-objects rather than booleans**, so
support and use are the same expression and TypeScript narrows it:

```ts
tv.player?.play();
speaker.multiroom?.link(originId);
```

**Every getter is a tracked read.** A façade is one object for its life
(`createDimmer(address)`, or `useBli().resources.dimmer(address)` in a
handler), and each getter below reads the live state under it: read
`dimmer.level.value` in JSX or a memo and that binding re-runs when the level
moves, and nothing else does. Never copy a getter's value into a local, and
never destructure one (`const { level } = dimmer` is frozen at the copy);
methods may be taken off freely. With an accessor address
(`createRenderer(() => props.address)`) the one object follows the resource
the accessor names, every read tracking the address too. The façades'
`subscribe` / `subscribeToField` throw in this edition: there is nothing to
listen to that a read does not already follow.

```tsx
const dimmer = createDimmer(() => props.address);
<input type="range" min={dimmer.levelMin} max={dimmer.levelMax}
       value={dimmer.level.value}
       onInput={(e) => void dimmer.setLevel(e.currentTarget.valueAsNumber).catch(() => undefined)} />
```

Selection is by the **standard resource type** — the `type` segment of the HIP
address — because that is what both the address and the SRT tables key on. A
driver's own label for a product ("B&O Product") never reaches here. A type
with no façade gets `GenericResource`, which is not a dead end.

```
DIMMER  SHADE  BUTTON  GPIO  THERMOSTAT_1SP  THERMOSTAT_2SP
ALARM  ALARM_ZONE  ALARM_SENSOR  SYSTEM  MACRO  CAMERA
RENDERER  SOURCE  MATRIX  'AV renderer' → Renderer
```

`RENDERER` is the current standard type for **every** product; `AV renderer` is
the **legacy** type used for B&O **NetworkLink** products only. Both map to the
same `Renderer` façade, which is what lets one panel drive both — but they
declare different names, so see `bli-app:renderers`.

---

## Renderer (`RENDERER`, and also `SOURCE`, `MATRIX`, legacy `AV renderer`)

```ts
renderer.power        { canTurnOn, canStandby, turnOn(), standby(), reboot() }
renderer.input        { value, select(input), list() }
renderer.sources      readonly Source[]            // from the document
renderer.volume       { value, muted, canSet, max, set(level), up(), down(), setMute(on) }

renderer.player?      { state, nowPlaying, details, art, isPlaying,
                        play(), pause(), stop(), next(), previous(), seek(s) }
renderer.channel?     { current, up(), down(), digit(n), select(ch), list() }
renderer.navigation?  { press(key) }   // UP DOWN LEFT RIGHT ENTER RETURN EXIT RED GREEN YELLOW BLUE
renderer.application? { launch(name), list() }
renderer.keyboard?    { sendText(text) }
renderer.custom?      { send(command), list() }

renderer.multiroom?   { origin, type, ownId, ownJid, experienceKey, following, isLinked,
                        join(), link(id, type?), expand(id, type?), unlink() }
                      // low-level: link/expand send what you give them. For a
                      // join or bring-in, use createMultiroom()'s plans, which
                      // check the multiroom type both products share

renderer.content?     ContentCapability
renderer.radio?       RadioCapability
renderer.playqueue?   PlayqueueCapability

renderer.playContent(item, options?)    // tunes or queues, as the provider requires
renderer.enqueueContent(item, options?)
```

**Power, volume and transport send what the resource declares.** Each is a
list of candidate spellings resolved against the resource's declared
commands — never a switch on the type name — and the first declared one is
sent. None declared: nothing is sent, the call rejects ("declares no …
command"), and `canTurnOn` / `canStandby` / `volume.canSet` are false, so
the control is disabled rather than sending a command that matches nothing.

| operation | candidates (first declared wins) |
|---|---|
| `power.turnOn` | `TURN_ON` |
| `power.standby` | `STANDBY`, `Standby` (NetworkLink) |
| `volume.set` | `SET_VOLUME` → `VOLUME` 0..100; `Volume level` → `Level` 0..90 (NetworkLink) |
| `volume.value` | the `VOLUME` state, else `volume` (NetworkLink) |
| `player.play` … `seek` | `PLAY` `PAUSE` `STOP` `NEXT` `PREV` `SEEK` |

`volume.value`, `volume.set` and `volume.max` are on the product's own
scale: 0..100 for `SET_VOLUME`, 0..90 for `Volume level`. A published
`specs` parameter's name and `max` win over these. A NetworkLink product
declares no transport at all, so its `player` controls are disabled.

**There is no power state.** Neither the SRT nor any façade reports whether
a product is on. Infer it from `INPUT`, as the SDK's own optimistic echo
does (and bli-mockup with it): `STANDBY` reports `INPUT=""`, `SELECT_INPUT`
reports the input chosen. An empty `INPUT` is standby; any other value is on;
`undefined` is not yet known — draw neither. Never guess it from `VOLUME` or
`STATE`: a product in standby may keep its last volume and report
`STATE=Stop`.

Three things read from a real driver rather than the spec:

- **`JOIN` takes NO arguments.** It joins whatever experience it finds.
  **`LINK`** is the one that takes an id. **`EXPAND`** pushes the current
  experience outward. Three different operations, named as such.
- **`SET_CONTENT_ID` and `ADD_ITEM` are not interchangeable.** Radio cannot be
  queued; queued music cannot be tuned. What a product queues is published
  (`ADD_ITEM` declared, the provider in `contentProviderTypes` or a source's
  `providerTypes`); `playContent()` applies it, and
  `renderer.playqueue?.canQueue(provider)` says it, so a panel keeps no list.
- **`isPlaying` compares case-insensitively** — Mozart publishes `"Play"`,
  and a panel hard-coding lowercase silently never matches.

### Browse tabs

`renderer.browseTabs` (and `browseTabs(index, renderer)`) is the list of
provider tabs for a RENDERER: its own types, then the types a standalone
`CONTENT_PROVIDER` searches for it, each with its `host`. `renderer.content`
sends a standalone tab's queries to that host; `playContent` stays on the
RENDERER. `resources.contentProvider(address)` is the provider's own façade
(content only, never a RENDERER).

### Capability gates

They are deliberately wide, because a live NetworkLink product carries no
`CONTENT_PROVIDER` capability and declares no `SEARCH`, yet answers the radio
queries perfectly well.

| capability | present when |
|---|---|
| `content` | `CONTENT_PROVIDER` or `BEOCLOUD:NETRADIO` capability, or it declares any of `SEARCH` `BROWSE` `CONTENT_DETAILS` `SEARCH_RADIO_STATIONS` `LIST_RADIO_FAVORITES` `GET_RADIO_METADATA`, or a standalone `CONTENT_PROVIDER` searches a type it plays (`bli-app:renderers` → `content-routing.md`) |
| `radio` | `BEOCLOUD:NETRADIO`, or `SEARCH_RADIO_STATIONS` / `LIST_RADIO_FAVORITES` / `GET_RADIO_METADATA` |
| `playqueue` | `PLAYQUEUE` capability, or `LIST_PLAYQUEUE_ITEMS`, or `ADD_ITEM`, or any command starting `Playqueue ` |
| `player` | `PLAYER` capability, or it declares `PLAY` |
| `multiroom` | `MULTIROOM` capability (an `AV renderer` counts regardless) |

Each operation reports its own support — `canSearch`, `canBrowse`,
`canSearchRadio`, `canList`, `canReorder` — because "can browse" and "can
search" are different questions on the same product.

---

## The other types

Every façade has `resource.online` — a **`FieldValue<boolean>`**, not a
boolean (the `ONLINE` state). Read `.value`: `dimmer.online.value !== false`;
`dimmer.online !== false` typechecks and is always true.

Verified against the SDK's façades. **A façade accessor that
returns a `FieldValue` returns it directly** — `dimmer.level.value`, not
`dimmer.level()`.

```ts
// DIMMER
dimmer.level                 FieldValue<number>   // 0..100, clamped to the declared range
dimmer.levelMin / levelMax   number
dimmer.isSwitch              boolean              // configuration.nonDimmable === true
dimmer.isOn                  boolean | undefined
dimmer.setLevel(pct) / turnOn() / turnOff()
dimmer.color?                { value: FieldValue<Hsv>; set(hsv) }
dimmer.colorTemperature?     { value: FieldValue<number>; set(value) }
                             // value as the driver reports it — see below

// SHADE
shade.level / shade.tilt     FieldValue<number>
shade.raise() / lower() / stop()
shade.position?              { set(level) }       // only when it declares SET
shade.tiltControl?           { set(tilt); raise(); lower(); stop() }
shade.preset(n)

// BUTTON
button.state                 FieldValue<string>
button.press() / hold() / release() / tap()
button.needsConfirmation     boolean              // the `confirm` hint (BUTTON only; any façade: .hints)
resource.hints               { confirm, compact, cam, onScenesView, notOnScenesView,
                               onDimmerView, onShadeView, onThermostatView }
                             // every key present, a missing hint false — follow them
                             // (bli-app:publishing §6)

// GPIO
gpio.state                   FieldValue<boolean>
gpio.set(on) / toggle() / pulse()
gpio.deviceClass             string | undefined   // configuration.class ?? .classes
                                                  // e.g. "door" — render it as a DOOR

// THERMOSTAT_1SP / _2SP  (shared base)
thermostat.temperature       FieldValue<Temperature>
thermostat.mode / modes / setMode(m)
                             // modes: configuration.availableModes (CSV, the device's
                             // own subset, in its order) when published, else the
                             // values the MODE state declares
thermostat.humidity?         FieldValue<number>
thermostat.fan?              { auto; speed; speeds; setAuto(b); setSpeed(s) }
thermostat.ecoMode?          { value; set(b) }
thermostat1SP.setpoint / setpointMin / setpointMax / setSetpoint(v)
thermostat2SP.heatSetpoint / coolSetpoint / setHeatSetpoint(v) / setCoolSetpoint(v)

// ALARM and its parts
alarm.mode / triggered / ready
alarm.arm('ARM HOME' | 'ARM AWAY' | string, code?) / disarm(code?)
alarm.trigger('FIRE' | 'BURGLARY' | 'PANIC')
alarmZone.open / triggered / bypassed / trouble
alarmSensor.state            FieldValue<boolean>

// CAMERA — URLs, not fetches
camera.snapshotUrl(cacheBust?) / mjpegUrl() / hlsUrl({ substream })
camera.panLeft() / panRight() / panStop()
camera.tiltUp() / tiltDown() / tiltStop()
camera.zoomIn() / zoomOut() / zoomStop()
camera.home() / preset(n)
camera.supportsRtsp / supportsSubstream

// MACRO
macro.fire() / collapse() / cancel()
macro.isUserMacro            boolean              // raw.user; absent ⇒ TRUE
macro.isTimer                boolean              // raw.timer; absent ⇒ false

// SYSTEM
system.connection            FieldValue<string>
system.test(address?, type?)
```

**A thermostat's temperatures may carry their unit.** A real gateway reports
`SETPOINT=30C&TEMPERATURE=28C` and `COOL SP=24C&HEAT SP=21C` (the SRT allows
a `C`/`F` suffix on a state's temperature). The façade reads them: an
attached `C`, `°C`, `F` or `°F` wins over the published
`units.temperature`, which is what a bare number means. What
`setSetpoint(v)` sends is unchanged: a bare number in the published unit.

**A colour DIMMER: drivers differ, so read what yours reports.** The SDK
passes both values on as reported and applies no brightness rule — any rule
would be a guess that is wrong for some driver.

- **`COLOR TEMPERATURE`** is kelvin in the SRT (2000–10000), but the
  gateway's own Dummy driver ("Colored light with warmth and vibrancy")
  reports a **warmth percentage, 0–100**. Read as kelvin, 44 is pure red.
  The range a command descriptor shows does not settle it: with no `specs`
  published (the usual case) it comes from the SDK's SRT table and says
  2000–10000 for every driver. Know your driver, or look at the values the
  resource actually reports, before treating it as kelvin; `2700K` with its
  `K` is read too.
- **`LEVEL` against the V of `COLOR` (`hsv(H,S,V)`).** The SRT defines V
  0–100 and says nothing about how it relates to `LEVEL`. Measured on the
  Dummy driver: a picked colour's brightness arrives in V with `LEVEL`
  unchanged (`COLOR=hsv(223,73,100)&LEVEL=0`), and a colour change may also
  arrive with V=0 while the lamp stays lit at `LEVEL=100`. A rule that works
  there: a colour at V=0 carries hue and saturation only; only `LEVEL`
  turns the lamp off; otherwise brightness comes from whichever of `LEVEL`
  and V changed last (compare their `updatedAt`, which moves only when the
  value moves). Check it against your driver; another may differ.
- The gateway answers every change with the **whole state line** (`COLOR`,
  `COLOR TEMPERATURE`, `LEVEL`, `VIBRANCY`), unchanged fields included.

**A camera URL is a URL.** `/a/webview/` and `/hls/` are in the CSP for
`img-src` and `media-src` — they are *shown*, never fetched. Putting one
through `fetch()` is blocked.

## Standard names: two conventions, both real

- **RENDERER-family commands use UNDERSCORES**: `SET_VOLUME`, `SELECT_INPUT`,
  `SET_CONTENT_ID`, `ADD_ITEM`, `MOVE_ITEM`.
- **Every other SRT uses SPACES**: `SET SETPOINT`, `SET COLOR TEMPERATURE`,
  `SET TILT`, `PAN LEFT`, `TRIGGER ALARM`, `SET FAN SPEED`.

Argument names follow the same split — `VOLUME`, `INPUT`, `PROVIDER_TYPE`
against `LEVEL`, `VALUE`, `NUM`, `COLOR TEMPERATURE`. **Carry them verbatim.**
There is no rule to derive one from the other, and normalising breaks whichever
convention you did not pick.

## Optional capabilities are gated on what is DECLARED

Not on the type. `dimmer.color` exists when the resource has the `Color`
capability **or** declares a `COLOR` state; `shade.position` exists when it
declares `SET`. That is why `?.` is the whole API: support and use are the same
expression.

```ts
shade.position?.set(40);      // does nothing on a shade that only declares RAISE/LOWER
dimmer.colorTemperature?.set(2700);
```

## Coercion

One place, once:

```ts
toBoolean(raw)     // "0"/"1"/"true"/"yes"/"on"
toNumber(raw)      // strict: "30C" and "50%" are undefined
toHsv(raw)         // "hsv(210,80,100)" — H 0..360, S/V 0..100; spaces and decimals
                   // ("hsv( 223.5 , 73 , 100 )") read; anything else undefined
formatHsv(colour)
toTemperature(raw, unit)   // "30C" / "21.5 °C" / "70°F" / "21": an attached unit
                           // wins over `unit`; kelvin is not a room temperature
toColourTemperature(raw)   // "2700" or "2700K", passed on as reported; any bare
                           // number toNumber reads ("2.7e3") reads the same
toMeasurement(raw, units)  // the one number-plus-unit parser: { value, unit? },
                           // units a map of accepted spellings (case-insensitive).
                           // A bare number reads exactly as toNumber reads it;
                           // with a unit: sign and exponent too ("+21C", "2.7e3K").
                           // "1e3" is a thousand, never 1 in unit "e3"
matchesEnum(raw, expected)     // case-insensitive: drivers publish "Play"
isCustomValue(raw)             // vendor extensions are prefixed "_"
parseDetails(raw)              // "key:value;key:value;" → object
mapField(field, fn)            // FieldValue<A> → FieldValue<B>
clamp(value, min?, max?)
```

`parseDetails` handles the SRT's semicolon list. NetworkLink products also emit
a newline form (`Album: …\nArtist: …`) — that one is the app's to parse, and
worth doing rather than showing the raw string.
