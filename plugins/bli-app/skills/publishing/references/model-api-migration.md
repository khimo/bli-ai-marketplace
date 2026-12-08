# Porting a panel off the model API

Worked replacements. The pattern is always the same: the model API needed
several subscriptions joined on numeric ids; the publishing document has the
answer already joined, because **its structure is the addressing scheme**.

---

## zones + resources + resourceSpecs → the index

```ts
// BEFORE — three subscriptions, cross-referenced by id
const { data: zones }     = useModelSubscription('zones', d => d as BLiZone[], []);
const { data: resources } = useModelSubscription('resources', d => d as BLiResource[], []);
const { data: specs }     = useModelSubscription('resourceSpecs', d => d as BLiSpec[], []);

const renderers = resources.filter(r => {
  const spec = specs.find(s => s.id === r.links?.spec);
  return spec?.type === 'AV renderer'
      || (spec?.type === 'RENDERER' && spec.capabilities?.includes('MULTIROOM'));
});
```

```ts
// AFTER — one walk, and hasCapability already knows the AV-renderer rule
const { index } = useBli();        // the session's live index: stable, its reads tracked
const renderers = index.allResources()
  .filter(r => r.type === 'RENDERER' || r.type === 'AV renderer')
  .filter(r => !r.hide)
  .filter(r => index.hasCapability(r.address, 'MULTIROOM'));
```

The zone a resource is in is `resource.zone` — no lookup. Its area is
`resource.zone.area`.

---

## states → the store

```ts
// BEFORE
const { data: states } = useModelSubscription('states', d => d as BLiState[], []);
const state = states.find(s => s.id === resource.links?.state);
const volume = state?.VOLUME ?? state?.volume ?? 0;
```

```tsx
// AFTER — one tracked read per resource, in the component that draws it
const volume = createResourceField(address, 'VOLUME');   // an accessor
// ... <span>{volume().value}</span>, read where it is drawn
// or, when the field name depends on the product's dialect:
const view = createResourceState(address);              // tracked getters: view.fields.X
```

The `?? state?.volume` fallback is the model API leaking a dialect difference.
Resolve it properly — see `bli-app:renderers`.

---

## rendererGroupNodes → productGroups

```ts
// BEFORE — node ids, then node→resource links
const { data: nodes } = useModelSubscription('rendererGroupNodes', …, []);
const byId = new Map(nodes.map(n => [n.id, n]));
const followers = new Set(nodes.filter(n => n.links.master !== null)
                               .map(n => n.links.resource));
```

```ts
// AFTER — published, resolved by the SDK
const groups = createProductGroups();        // an accessor; core: resolveProductGroups(index)
const visible = createMemo(() => groups().hideFollowers(resources(), { keep: (r) => diverging(r) }));
groups().masterOf(address);                  // the master it directly follows
groups().rootMasterOf(address);              // the top of a chain
const status = createFollowerStatus(address);   // live: read status.isFollowing where it is drawn
```

Do not rebuild this by hand: the addresses are matched whole against
`configuration.hipAddress`, `slaves` are direct followers only (a chain must
be walked), and the list is not filtered by user. All three are easy to get
wrong. See `product-groups.md`.

`volumeAdjustFactor` has no published counterpart. If a panel used it, that is
a real gap: derive nothing, and raise it.

---

## blobs → imageUrl

```ts
// BEFORE — a blobs subscription, then base64 inlined into a data: URL
const blob = blobs.find(b => b.id === zone.links?.image);
const url = blob ? `data:${blob.mimeType};base64,${blob.data}` : zone.defaultImageURL;
```

```ts
// AFTER
const url = index.imageUrl(zone);      // → "/blob/<file>"
```

**`/blob/`, never `/a/blob/`.** The `/a/` route serves the same bytes and is
not in the CSP, so it works in dev and is blocked once installed.

---

## inputConnections / blSources → sourcesOf

```ts
// BEFORE — a per-resource model request
fetch(`/a/model/resources/${id}/inputConnections`)
```

```ts
// AFTER
const sources = index.sourcesOf(address);
// name → show it; input → SELECT_INPUT's argument; multiroomId → what to join
```

---

## commandSpecs → declared shape + built-in knowledge

There is no replacement subscription, and none is needed for the standard
types: `index.commandsOf(address)` returns descriptors whose `parameters` come
from the published `specs` when present and from the SDK's SRT table
otherwise.

For a **vendor** command outside the standard set the argument name is genuinely
not published. Carry a small table in the app, keyed by the **verbatim wire
name** and never by resource type:

```ts
const ARGUMENT_NAMES = {
  SET_VOLUME: 'VOLUME',
  'Volume level': 'Level',      // NetworkLink; from a device, not a spec
  SET_MUTE: 'MUTE',
  SELECT_INPUT: 'INPUT',
};
```

Better still, **derive it**: an `AV renderer`'s published `source.select.cmds`
contains the whole command *with* its argument name, so the panel can read the
dialect off the document rather than hard-coding it.

---

## macros and buttons → byType

```ts
// BEFORE — macros + resources + resourceSpecs + zones, joined four ways
```

```ts
// AFTER
for (const area of index.areas)
  for (const zone of area.zones) {
    const items = zone.resources.filter(r =>
      !r.hide && (r.type === 'MACRO' || r.type === 'BUTTON'));
  }
```

Fire a macro with **`FIRE`**, not `PRESS` — see `facades.md`. Offer neither
`COLLAPSE` nor `CANCEL` on a face.

---

## projectInfo → meta

```ts
index.meta.project      // the installation's name
index.meta.sn
index.meta.type         // "BLI" / "BLGW"
index.meta.fwversion
index.meta.license
index.meta.timezone
index.meta.units.temperature
```

---

## clientStoredValues → localStorage

There is no replacement, deliberately. Keeping preferences on the gateway
brings roles, write permissions, override merging and a reconcile-on-reset —
none of which is about the panel, and all of which has to be got right.

```ts
// One JSON blob per concern, and every access guarded: localStorage THROWS
// outright in Safari private mode and when a browser blocks site data.
function read<T>(key: string): T | undefined {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw) as T;
  } catch { return undefined; }
}
```

Tell the user when it will not persist rather than pretending a change was
saved. A panel that cannot store still runs, on defaults, for the session.

---

## The order to do a port in

1. **Inventory.** Grep the old app for `useModelSubscription`, `/a/model/`,
   `model://`, and every field name it reads off a state object. That list is
   the whole job.
2. **Build the model layer first** — the pure functions that answer the app's
   domain questions from `(publishing, live state)`. Test them with no DOM.
3. **Then the components**, which should get thinner: most of what they did was
   joining ids.
4. **Keep a captured document** from a real gateway and test against it. The
   two facts that will surprise you — no `specs`, and no `multiroomId` on an
   AV renderer — are only visible in a real one.
5. **Run the hard-rule audit** (`/bli-app:audit`) before calling it done.
