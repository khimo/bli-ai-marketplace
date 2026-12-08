# Product groups

Tags: **[spec]** the publishing document's specification; **[unverified]**
how the gateway is expected to behave, not yet seen on the wire — no
captured document with a non-empty `productGroups` exists yet. Build for it,
and do not promise more than it says.

## What a product group is

[spec] An installer configuration: one **master** and one or more
**followers** that play along with it. Meant for B&O products. Only the
installer creates or edits groups; an app cannot.

[unverified] The gateway keeps followers in step by watching the master and
sending the followers ordinary commands. Every member stays a normal resource
with its own states and commands.

## How to read it

[spec] Top level of the document, `productGroups` — may be missing or empty:

```json
{ "id": 1401,
  "master": "Main/Living room/RENDERER/TV",
  "slaves": ["Main/Living room/RENDERER/Speaker"] }
```

- `master` and `slaves` are unencoded **HIP addresses**, not resource ids.
  Match them exactly against each resource's `configuration.hipAddress`; fall
  back to joining `area/zone/type/name` only when that is absent. Never split
  them on `/` — names may contain one.
- [unverified] A group with no followers is omitted.
- [unverified] `slaves` are **direct** followers only. A product may follow one
  master and lead another: walk the masters upward to find the top.
- [unverified] The list is **not filtered by user**, while zones may be: an
  address may name a product the signed-in user cannot see. Skip what does
  not resolve, and drop a group whose master does not resolve — hiding its
  followers would hide products behind one the user cannot see.
- [unverified] A document fetched while the gateway is loading or saving is
  empty overall. Treat an empty `productGroups` as "removed" only when the
  rest of the document is there.

The SDK does all of this:

```ts
const groups = createProductGroups()();     // an accessor; read it where it is drawn or in a memo
groups.groups;                               // [{ id, master, followers }], resolved to resources
groups.masterOf(address);                    // the master it directly follows
groups.rootMasterOf(address);                // the top of the chain
groups.followersOf(address, { transitive }); // direct, or all the way down
groups.isFollower(address); groups.isMaster(address);
groups.hideFollowers(list, { keep });        // the default presentation, below
```

## When it changes

[spec] With the configuration only. It is not live state: reload the
document when the gateway announces a new revision (`useBli().refreshIndex()`
and the SDK's revision watch). Membership never arrives over HIP.

## Following right now

Membership says a product **should** follow; whether it **is** following is
live. It is following (the SDK's rule; the observed reports are in the
`bli-app:renderers` skill, §3) while its `MULTIROOM_TYPE` matches the master's, the
JIDs of their origins are **equal** (`jidOf`, the text after the first `:` —
never a substring test), and that JID is not the product's own.

```tsx
const status = createFollowerStatus(address);   // tracked getters: never destructure them
// <Show when={status.isFollowing}>follows {status.master?.name}</Show>
```

A different question from "whose music is playing here?": a product can
follow another without any group, because somebody joined it. That is
`createPlaybackLeader(address)` (its origin's JID is not its own; the leader is
its `SELECTED_SOURCE`) — see bli-app:resources `references/play-queue.md`.
Every experience in the house, live: `createExperiences()`.

## Behaviour [unverified]

- When the master selects or starts a source, the gateway joins every
  follower to it; a follower's `MULTIROOM_ORIGIN` then shows the master.
- A joined follower gets the master's volume times its own factor, and its
  mute. The factor is not published.
- A follower playing something else gets neither, and is pulled back on the
  master's next source selection.
- Commands sent to a follower go to the follower, not to the master.
  Transport and standby are not passed on.
- Legacy (`AV renderer`) followers: whether they are joined automatically is
  not known.

## Default presentation

- Show the top master; **hide every follower** unless the user asks to see
  them. Control the group through the master.
  `groups.hideFollowers(resources)` is exactly that.
- A follower **playing its own thing** is a product in its own right at that
  moment: let it through while it diverges.

  ```ts
  const visible = groups.hideFollowers(resources, {
    keep: (r) => shownByUser.has(r.id) || diverging(r),
  });
  ```

  Diverging means it has a multiroom experience of its own and is not
  following its master: `multiroomSourceOf(view)` is defined (it reads
  `MULTIROOM_ORIGIN`, or `sourceUniqueId` on a legacy product) and
  `isFollowing(view, masterView)` is false. An idle follower stays hidden.
  The predicate reads live state, so compute the list in a `createMemo` that
  reads the followers' and their masters' state: it is recomputed when one
  of them moves — the panel template's
  `src/panel/groups.ts` does exactly that.
- Optional: "+2 products" on the master; "follows <master>" on a revealed
  follower.
- A follower's own volume is a temporary trim until the master's next change.
- Never send a follower the master's volume (the gateway does) and never
  invent a factor. Whether followers are shown is a local preference: keep it
  in `localStorage`.

## Three things called "group"

| | Product group | Multiroom link | Speaker group |
|---|---|---|---|
| What | Installer-configured master + followers | A product joining another's experience | A product's own speaker layout |
| Set by | The installer | The user or an automation | The product or installer; the user picks the active one |
| Seen as | `productGroups` in the document | Live `MULTIROOM_ORIGIN` / `MULTIROOM_TYPE`; `LINK`, `UNLINK`, `JOIN`, `EXPAND` | `_SPEAKER_GROUP`, `_SET_SPEAKER_GROUP?ID=`, `LIST_SPEAKER_GROUPS`, or "Speaker group: …" custom commands |
| Live? | No — with the revision | Yes | The active one is live; the list is the product's configuration |

[spec] Names starting with `_` are vendor extensions: use them only where a
resource declares them. A legacy product that declares "Speaker group" with
no query for its options gets free text or nothing.
