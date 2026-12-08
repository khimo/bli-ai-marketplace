# The types a panel meets

**Scope, so this file is not mistaken for the spec.** Everything below is
either (a) what the SDK's façades send and its built-in argument table knows,
or (b) observed in a captured `/blgwpservices.json`. It is the *panel-facing* subset.

**For the authoritative SRT contract** — every state, command, event, value
range and mandatory/optional marking, as drivers implement it — read
`srt-spec.json` beside this file through `scripts/srt.mjs <TYPE>`. It is the
gateway team's spec, which is the single point of truth. This file does not restate it and must not be treated as a substitute:
if the two disagree, that one is right.

---

## Types the SDK gives a typed façade

```
DIMMER  SHADE  BUTTON  GPIO  THERMOSTAT_1SP  THERMOSTAT_2SP
ALARM  ALARM_ZONE  ALARM_SENSOR  SYSTEM  MACRO  CAMERA
RENDERER  SOURCE  MATRIX  'AV renderer'
```

Anything else gets `GenericResource` — which is not a dead end, and is the
branch a panel must always keep.

---

## The wire names the SDK's façades use

As the SDK's façades send them. This is *what the SDK sends*, not a claim about what every driver declares — always check the
resource's own `states` and `commands`.

**States**

```
DIMMER          LEVEL  COLOR  (COLOR TEMPERATURE)
SHADE           LEVEL  TILT
BUTTON          STATE
GPIO            STATE
THERMOSTAT      TEMPERATURE  MODE  HUMIDITY  FAN SPEED  FAN AUTO  ECO MODE
  _1SP          SETPOINT
  _2SP          HEAT SP  COOL SP
ALARM           MODE  ALARM  READY
ALARM_ZONE      OPEN  ALARM  BYPASSED  TROUBLE
ALARM_SENSOR    STATE
SYSTEM          CONNECTION
any type        ONLINE
```

**Commands**

```
DIMMER          SET  TOGGLE  SET COLOR  SET COLOR TEMPERATURE
SHADE           SET  RAISE  LOWER  STOP  SET TILT  RAISE TILT  LOWER TILT
                STOP TILT  PRESET
BUTTON          PRESS  HOLD  RELEASE  TAP
GPIO            SET  TOGGLE  PULSE
THERMOSTAT      SET MODE  SET FAN SPEED  SET FAN AUTO  SET ECO MODE
  _1SP          SET SETPOINT
  _2SP          SET HEAT SP  SET COOL SP
ALARM           ARM  DISARM  TRIGGER ALARM
CAMERA          PAN LEFT/RIGHT/STOP  TILT UP/DOWN/STOP  ZOOM IN/OUT/STOP
                HOME  PRESET
MACRO           FIRE  COLLAPSE  CANCEL
SYSTEM          TEST
```

**Note the convention split.** Everything above uses **spaces**; the RENDERER
family uses **underscores** (`SET_VOLUME`, `SELECT_INPUT`, `SET_CONTENT_ID`).
Both are standard. Carry them verbatim.

---

## Arguments the SDK knows without a `specs` table

The SDK's built-in argument table. Real gateways publish no `specs`, so this
table is the usual path rather than the exception.

| command | argument | type |
|---|---|---|
| `DIMMER:SET` | `LEVEL` | int 0–100 |
| `DIMMER:SET COLOR` | `COLOR` | color, `hsv(h,s,v)` |
| `DIMMER:SET COLOR TEMPERATURE` | `COLOR TEMPERATURE` | int 2000–10000 |
| `SHADE:SET` | `LEVEL` | int 0–100 |
| `SHADE:SET TILT` | `TILT` | int 0–100 |
| `SHADE:PRESET` | `NUM` | int 0–30 |
| `GPIO:SET` | `VALUE` | bool |
| `THERMOSTAT_1SP:SET SETPOINT` | `VALUE` | temperature |
| `THERMOSTAT_2SP:SET HEAT SP` / `SET COOL SP` | `VALUE` | temperature |
| `*:SET MODE` / `SET FAN SPEED` | `VALUE` | enum |
| `*:SET FAN AUTO` / `SET ECO MODE` / `SET SCHEDULE` | `VALUE` | bool |
| `*:SET_VOLUME` | `VOLUME` | int 0–100 |
| `*:SET_MUTE` | `MUTE` | bool |
| `*:SELECT_INPUT` | `INPUT` | from the published `sources` |
| `*:SEEK` | `TIME` | int, seconds |
| `*:SEND_DIGIT` | `DIGIT` | int 0–9 |
| `*:SELECT_CHANNEL` | `CHANNEL` | from `LIST_CHANNELS` |
| `*:LAUNCH` | `APPLICATION` | from `LIST_APPLICATIONS` |
| `*:SEND_TEXT` | `TEXT` | string |
| `*:CUSTOM_COMMAND` | `COMMAND` | from `LIST_CUSTOM_COMMANDS` |
| `ALARM:ARM` | `MODE`, `CODE` | enum `ARM HOME`/`ARM AWAY`; string |
| `ALARM:DISARM` | `CODE` | string |
| `ALARM:TRIGGER ALARM` | `ALARM` | enum `FIRE`/`BURGLARY`/`PANIC` |
| `CAMERA:PRESET` | `NUM` | int |
| `*:LINK` / `EXPAND` | `MULTIROOM_ID`, `MULTIROOM_TYPE` | both mandatory; `MULTIROOM_TYPE` a type both products' `multiroomTypes` list (`beoLink` for one that publishes none; omitted or empty: nothing happens; no shared type: the gateway refuses the link). LINK takes the experience's source id (`<prefix>:<jid>`), EXPAND the target's device JID (a source id is acknowledged and ignored) |
| `*:Link to source by id` | `sourceUniqueId` | the legacy join: the experience's source id |
| `*:Expand` | `multiroomId` | the legacy bring-in: the target's device JID |
| `*:SET_CONTENT_ID` | `PROVIDER_TYPE`, `ID` | the radio command (`beoCloud:netRadio`); URIs too |
| `*:SET_TV_CONTENT` | `ID`, `SECONDS`, `PROVIDER_TYPE` | an AV Content Server file on a TV: `PROVIDER_TYPE` `avContentServer`, `SECONDS` 0..999999 |
| `*:ADD_ITEM` | `ID` `PROVIDER_TYPE` `TYPE` `PLAY_NOW` `ART` `DETAILS` | all six mandatory; `PROVIDER_TYPE` a provider the product queues (published in `contentProviderTypes` or a source's `providerTypes`, or one the standard queues; never radio), verbatim; `ART`/`DETAILS` `""` when none; `TYPE` `track`/`playlist`/`album`, only a value the resource declares; a namespaced artist or album (`artist:<n>`) goes as `playlist`, id unchanged |
| `*:REMOVE_ITEM` / `SET_INDEX` | `INDEX` | int ≥ 0, a 0-based position in the list last read |
| `*:MOVE_ITEM` | `FROM`, `TO` | int ≥ 0, 0-based positions |
| `*:SET_SHUFFLE` | `SHUFFLE` | bool |
| `*:SET_REPEAT` | `REPEAT` | enum `None`/`Current`/`All` |

The table is the SRT's, not the driver's. `COLOR TEMPERATURE` is the known
case where they part: the gateway's own Dummy driver reports and takes a
0–100 warmth, not kelvin, though this table says 2000–10000 for it too. And
a temperature state may carry its unit (`SETPOINT=30C`): the façades read
it, an attached unit winning over `units.temperature`.

`createParameterOptions()` resolves permitted values from the cheapest source that
can answer: the descriptor, then the publishing document (`sources`,
`customCommands`, `zones`), then a HIP data query. Never anything else.

---

## Casing really is per-query

Grounded in a live capture of the data queries
(a capture of real content queries kept in the SDK repository), which shows both conventions inside one
product:

```
SEARCH                  { providerType, filter, type, offset, count }   lowercase
LIST_PLAYQUEUE_ITEMS    { OFFSET, COUNT }                               UPPERCASE
SEARCH_RADIO_STATIONS   { TERM }                                        UPPERCASE
```

`LIST_PLAYQUEUE_ITEMS` declares `OFFSET` and `COUNT`, but **never send
`COUNT`**: the query fails with `e CMD`. Ask for the whole queue and page
locally; `OFFSET` is optional. An empty queue answers `"items": {}` — an
object, not `[]`.

There is no rule. Carry every parameter name exactly as published.

---

## Reading a resource you have never seen

```ts
const { index } = useBli();
const definition = index.resource(address)!;   // tracked reads: inside JSX or a memo
const commands = index.commandsOf(address);
const states = index.statesOf(address);
const state = createResourceState(address);    // tracked getters, never destructured

definition.capabilities   // optional SRT parts it implements
definition.queries        // the data queries it answers — the best content signal
definition.configuration  // per-product facts: multiroomId, contentProviderTypes, icon…
definition.hints          // confirm, compact, cam, onShadeView, …
definition.hide           // the installer hid it
commands                  // CommandDescriptor[]: name, label, parameters, steps, compound
states                    // StateDescriptor[]: name, type, values
state.fields              // live values, each with status/confirmed/pending
```

That is enough to render **any** type usefully: every declared state with its
value and provenance, and a control per command built from its argument shape.
A vendor extension (`_TURBO`, `_BATTERY STATE`) arrives through exactly the
same path and is shown the same way.
