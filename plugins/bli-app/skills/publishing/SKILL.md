---
name: publishing
description: /blgwpservices.json — the BLI publishing document, and how to get everything a panel needs out of it. Use when looking for zones, resources, capabilities, sources or inputs, product groups, zone images, command arguments, the installer's presentation hints (confirm, compact, on camera/scenes view…), or anything that used to come from the model API. Covers what the document really carries (more than it looks), what a real gateway omits, and the old-model-API-to-publishing migration.
---

# The publishing document

`/blgwpservices.json` is two things at once: **the project tree**, and **the
sign-in endpoint** — a `HEAD` carrying `Authorization: X-Basic` returns the
session cookie.

Together with HIP it is the *only* place a panel may get information. It
carries more than it appears to.

---

## 1. The hinge: identity IS the address

```
area.name / zone.name / resource.type / resource.name
```

That four-segment path is the HIP address. This is why nothing in a panel has
to join anything on a numeric id — the document's structure *is* the addressing
scheme. The old model API needed five subscriptions cross-referenced by id to
answer "which renderers are in the kitchen"; here it is one walk of the tree.

`buildPublishingIndex(document)` normalises it and applies the spec's
compatibility rule once: **missing entities are false, empty or zero;
unrecognised entities are ignored but preserved on `raw`** for an app that
knows better than the SDK does.

```ts
index.meta                     // project, sn, type, fwversion, license, timezone,
                               // units.temperature, configurationEdition, …
index.areas                    // Area[] → zones → resources / systems
index.zone(zoneAddress)
index.resource(address)
index.resourcesOf(zone) / allResources() / byType(t) / byHint(h) / byCapability(c)
resource.hints                           // { confirm, compact, cam, … } — every key, missing = false (§6)
index.hasCapability(address, c)          // case-insensitive, knows the AV-renderer rule
index.globalZone() / unassignedZone()
index.systemsOf(zone)
index.productGroups()                    // master / slaves
index.sourcesOf(address)                 // ← this is `inputConnections`
index.channelsOf(address, sourceName)
index.commandsOf(address)                // CommandDescriptor[] with parameters
index.statesOf(address)                  // StateDescriptor[]
index.specOf(address)
index.imageUrl(entity)                   // resolves blob:// → /blob/…
index.document                           // the raw thing, for anything unmodelled
```

Full wire shape, field by field: `references/wire-schema.md`.

---

## 2. What a real gateway actually publishes

Verified against a live capture — and each of these breaks something if you
assume otherwise:

- **No `specs` table.** Real gateways publish none. A command therefore arrives
  as a **bare name with no argument description**. `commandsOf` falls back to
  the SDK's built-in knowledge of the standard resource types, so `SET_VOLUME`
  is described and `"Volume level"` is not. This is the usual path, not the
  exception.
- **`configuration` is where the useful per-product facts live** —
  `multiroomId`, `multiroomTypes`, `contentProviderTypes`, `icon`,
  `hipAddress`. It is a free-form map; read it with `configString` /
  `configList`.
- **A NetworkLink `AV renderer` publishes no `multiroomId` in
  `configuration`.** Its id is on every one of its `sources`, as `sourceId`.
  If you need "this product's own multiroom id", check both.
- **`sources` carries three different strings and they are not
  interchangeable** — `name` (what a person calls it), `input` (what
  `SELECTED_SOURCE_INPUT` reports), `multiroomId` (what another product is told
  to join). See `bli-app:renderers`.
- **`queries` is the list of data queries that resource answers.** It is how
  you know whether a product can `SEARCH`, list a playqueue, or browse radio —
  far more reliable than its `capabilities`.
- **`hide: true`** means the installer hid it. Respect it on any face; it is
  still addressable.
- **`hints`** (`confirm`, `compact`, `cam`, `onShadeView`, …) are the
  installer's suggestions about presentation. Use them or don't, but do not
  invent your own semantics for them.
- **Zone images** are `image: "blob://file"` or `imageFile: "file"`. Resolve
  through `index.imageUrl()`, which produces **`/blob/…`** — never `/a/blob/`,
  which is not in the CSP.

---

## 3. Coming off the model API

Everything the model API was used for has a home here. This table is the whole
migration:

| model API | publishing / HIP |
|---|---|
| `zones`, `resources`, `resourceSpecs` | `useBli().index` — the tree, already joined, every read tracked |
| `states` | the live state: `createResourceState` / `createResourceField` |
| `rendererGroupNodes` (master/follower) | `createProductGroups()` — resolved masters and followers; raw: `index.productGroups()` |
| `blobs` (zone photographs) | `index.imageUrl(zone)` → `/blob/…` |
| `projectInfo` | `index.meta` |
| `inputConnections` | `index.sourcesOf(address)` |
| `blSources` | the same `sources` array |
| `commandSpecs` (argument names) | built-in SRT knowledge, plus a small app-level table for vendor commands |
| `macros`, `buttons` | `index.byType('MACRO')` / `byType('BUTTON')`, already in their zone |
| `areas` | `index.areas` |
| `customCommands` | published `resource.customCommands`, or `LIST_CUSTOM_COMMANDS` |
| `applications` | the `LIST_APPLICATIONS` data query |
| `multiroomLinks` | published resources + live `MULTIROOM_ORIGIN` |
| `clientStoredValues` | **nothing** — keep panel settings in `localStorage` |

Worked examples of each: `references/model-api-migration.md`.

The last row is a design decision, not a gap. A panel that keeps preferences on
the gateway needs roles, write permissions, override merging and a reconcile on
reset — and none of that is about the panel. `localStorage` makes the hard rule
trivially true and removes an entire class of state.

`productGroups`' `master` and `slaves` are **hipAddress strings**, matched
whole against `configuration.hipAddress` (the raw `area/zone/type/name` only
when that is absent; never split on `/`). `createProductGroups()` does it, walks
chains, and hides followers by default: `references/product-groups.md`.

---

## 4. Getting something that is not there

In this order, and stop at the first that works:

1. **Read the document again.** The thing you want is very often published
   under a name that does not match what the model API called it.
2. **Check `resource.queries`** for a data query that answers it.
3. **Derive it** from published data plus live state — "which speakers are in
   this experience" is not published and does not need to be.
4. **Degrade honestly.** Return `undefined`, render nothing or free text, and
   record the gap. Then report it to the gateway's maintainers (BeoLiving
   Intelligence support) so the gateway publishes it.

Never reach for the model API. See `bli-app:rules` §0 for why that is
absolute rather than preferred.

---

## 5. Refreshing

`useBli().refreshIndex()` re-fetches and rebuilds the index. `useBli().index`
is the live document: every read of it (`index.areas`, `index.resource(a)`,
`index.byType(t)`) is tracked, so read it where it is drawn or inside a
`createMemo`, and a document reload re-runs exactly those reads. Never copy
what it says into a local variable or a signal of your own at setup: a
Solid component runs once, so that copy is the first document forever.

**A running panel follows the configuration by itself — never poll.** The
gateway announces every configuration change over HIP: its system resource
publishes a `revision` that changes with it,

    s <area>/<zone>/SYSTEM/<HAGW|BLGW|BLI>/STATE_UPDATE?…revision=1234

named by the gateway's generation and placed wherever the project put it, so
match any SYSTEM resource with one of those names. `BliProvider` (and so
`BliApp`) watches for it (`watchConfiguration` in `./core`): a new revision
reads the document again, a reconnect and the screen waking check it with one
`HEAD`. The first revision seen is the baseline.

Two things that break it: a custom HIP `filter` that does not cover
`*/*/SYSTEM/*` (the announcement never arrives), and state copied out of the
index outside tracking (in a component's body before its JSX, or into a
signal of its own: the new document arrives and the screen keeps the old
values). `/bli-app:verify` announces a new revision through
bli-mockup and fails if the app never reads the document again.

---

## 6. The presentation hints: follow them; the only exceptions are written

An installer tells every app how to present a scene (MACRO) or a BUTTON: in
the gateway admin, *Interfaces → a zone → Options / Hints*, per resource. The
document carries them as `hints` on the resource. **Every app follows them
by default, for every resource it shows** — not only `confirm`, and not by
judgement: a scene is not "dangerous" because of its name, and a resource an
app picked as a stand-in for another does not inherit that one's hints.

The keys, with the labels the gateway's admin shows for them:

| key | admin label | what the app does by default |
|---|---|---|
| `confirm` | "Confirm" | asks before running it; the control carries no "Asks first" label — the question says so when pressed (`bli-app:ui` §0c) |
| `compact` | "Compact" | the compact presentation, where the app has one (a chip, a half-height tile) |
| `notOnScenesView` | "On scenes view" — **inverted**: ticked means the key is absent | a MACRO or BUTTON is on the app's scenes view unless this is set |
| `onScenesView` | "On scenes view" (the GPIO form) | a GPIO is on the scenes view only when this is set |
| `cam` | "On camera view" | offered alongside the cameras (a gate beside its camera) |
| `onDimmerView` | "On dimmer view" | offered with the lights |
| `onShadeView` | "On shade view" | offered with the shades |
| `onThermostatView` | "On thermostat view" | offered with the climate |

The admin offers them for BUTTON resources and macros (and, in debug mode,
GPIOs — but Confirm is on the BUTTON and macro forms only: no gateway
publishes `confirm` on a GPIO, a DIMMER or any other type). `onMatterBridge` ("On Matter bridge") is for the gateway's own Matter
bridge, not for apps.

**Reading them.** The index normalises every key above onto `Resource.hints`:
each is present, and **a missing hint is `false`** — so `resource.hints.confirm`
is always a boolean. `index.byHint('cam')` lists every resource with one set.
On a façade: `button.needsConfirmation` (BUTTON), and `resource.hints` on any
other (`createMacro(address).hints?.confirm` for a scene — there is no
`needsConfirmation` on MACRO). A key the SDK does not model is on
`index.document` (the raw resource's `hints`). The templates read them through
`src/hints.ts` (`asksFirst`, `isCompact`, `onScenesView`, `onCameraView`, …).

**The only exceptions are the app user's written authorizations**, one entry
each in the app's README under `## App rules on top of the published hints`:

```markdown
## App rules on top of the published hints

- **Porton** · `confirm` · asks before it opens, though the gateway does not ask
  > "Porton asks before it opens the gate" — owner, 2026-11-09
```

The resource in **bold**, the hint in `code`, what the app does instead, and
the user's own words quoted verbatim with who and the date. The resource is
named unambiguously: its published name when no other resource in the house
carries it, otherwise its full address as published, `Area/Zone/TYPE/Name`
(`- **Main/Gate/MACRO/Open** · …`). A name two resources share authorizes
neither — the user meant one of them, and the entry must say which. An
agent adds an entry only when the user wrote that request in the conversation
— never paraphrased into existence, never on its own judgement. An entry
without the quote authorizes nothing.

**Checked.** `/bli-app:verify` presses every control on the main screen (and what
it reveals, and what a dialog it opens offers) and fails a command that ran
without asking when its resource has `confirm`, or asked when it has not —
unless an entry authorizes it — saying how to fix it. `/bli-app:audit` flags an
entry with no quoted request, or whose bare name more than one resource of
the demo house shares (`/bli-app:verify` notes it against the house it is served). The placement hints (`cam`, scenes view,
`compact`, the views) are for the reviewer to check against the screens:
which screen is "the camera view" is the app's design.
