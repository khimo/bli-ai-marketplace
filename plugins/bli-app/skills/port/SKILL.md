---
name: port
disable-model-invocation: true
description: Port an existing BLI panel off the model API onto @khimo/bli-app — inventory what it uses, map each piece to publishing or HIP, then build it
argument-hint: "[path to the app being ported]"
allowed-tools: Bash, Read, Write, Edit, Grep, Glob, Skill, Agent, AskUserQuestion
---

Port the panel at **$ARGUMENTS** onto the SDK.

This command ports an app off the **model API** straight onto Solid. An app
already built on `@fna/bli-custom-app-react` is ported with
`/bli-app:from-react` instead: it keeps the model
layer and rewrites the components beside the original.

Load `bli-app:rules` and `bli-app:publishing` first, and read
`bli-app:publishing` → `references/model-api-migration.md` before writing
anything.

## 1. Inventory — do this before designing

```bash
grep -rn "useModelSubscription\|/a/model/\|model://" <path>/src | sed 's/:.*//' | sort -u
grep -rno "useModelSubscription(\s*'[a-zA-Z]*'" <path>/src | sort -u
```

Then list, for each subscription: **what question the app was asking it**. That
list is the whole job. Also collect every state field name the app reads off a
state object — the `?? state.volume` fallbacks are dialect differences leaking
through, and each one is a decision you now have to make properly.

## 2. Map it

Produce a table before writing code — old subscription → where the answer lives
now. The standard ones are in the migration reference; the ones that are not
are the risk, so name them explicitly and decide:

- **derivable** from published data plus live state → say how;
- **published under another name** → say where;
- **answered by a data query** → name the query;
- **genuinely not available** → the panel does without it and says so. Record
  it as a gap and report it to the gateway's maintainers (BeoLiving
  Intelligence support). Do not invent it, and do not reach
  for the model API.

`clientStoredValues` has no counterpart on purpose: panel settings go in
`localStorage`. That removes roles, write permissions, override merging and
reconcile-on-reset — none of which is about the panel.

## 3. Build the model layer first

Pure functions over `(publishing, live state)`, tested with no DOM. In a
multiroom panel that is: which resources are products, which are playing
together, what a source is called, which id joins an experience. Get those
right and the components become thin — most of what they did was joining ids.

Write the test first. Run it against a **captured** `blgwpservices.json` from a
real gateway, not invented data: real documents publish no `specs` table and
NetworkLink products publish no `multiroomId` in configuration, and a synthetic
document written from the spec quietly disagrees with both.

**Replace hand-built content and multiroom logic, do not carry it over.**
An original usually composes join ids, compares origins by substring, reads
`INPUT=beolink` as "following", keeps a list of queueable providers, or
sends `LINK` / `EXPAND` / `ADD_ITEM` / `SET_CONTENT_ID` / `BROWSE` itself.
Map each to the SDK:

- `createExperiences()` for who plays with whom (JID equality; the source id
  taken from the experience).
- `createMultiroom()` plans:
  - a target only where its plan is `available` (shared `multiroomTypes`),
    with the plan's `reason` where it is not;
  - Standby as leave only through `leavePlan`, which offers it to a
    follower alone.
- `createContentBrowse`: favourites are `mode: 'browse'` with no id; each page
  status is drawn as itself.
- `createContentPlayer()`:
  - `play` decides queued or tuned;
  - `canQueueProvider` decides "Add to queue";
  - `playAndConfirm` gives the outcome.

The rules are in `bli-app:renderers`, "Who can link with whom", and
`references/content-routing.md`, "Queued or tuned". List each such change as
a deliberate divergence (§6): the port then lists fewer targets, says
"not available" where the original said "nothing found", and claims no
"added" where nothing was queued (a `[bli]` log line instead, no label). That is the fix, not a regression.

## 4. Then the components

Follow `bli-app:ui`. Take the chance to fix what the original got wrong —
and **say so**, because a reviewer who only reads regressions will get a
correct fix reverted.

Write them in Solid 2.0's own idiom (`bli-app:sdk`), not as
the original's shapes translated: a component runs once, so read every prop
and every primitive's getter where it is drawn (never destructure one), lists
are `<For>`, conditions `<Show>`, async reads sit under `<Loading>` and
`<Errored>`, attributes are `class` and lowercase. Start from the template's
`src/entry.ts` (polyfills, `applyDeviceProfile`, then `start()`), and keep its
Effects setting, tier CSS, skeletons and press feedback.

## 5. Prove parity

Run `/bli-app:parity` against the original. Then `/bli-app:audit`, then
`/bli-app:check`.

## 6. Write down the divergences

A port is not finished until its `CLAUDE.md` (or README) says:

- where each model-API subscription went;
- what was **deliberately** not carried over, and why;
- what is a **known gap**, and what would close it.

Without that, every one of those decisions gets re-litigated by the next person
— or quietly "fixed" back.
