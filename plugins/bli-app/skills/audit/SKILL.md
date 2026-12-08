---
name: audit
description: Audit a BLI panel for hard-rule and CSP violations — the failures that are invisible in dev and total once installed
argument-hint: "[directory]"
allowed-tools: Bash, Read, Grep, Glob, Skill, Agent
---

Audit the panel in **$ARGUMENTS** (default: the current directory).

## 1. The static scan

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/audit.mjs <directory>
```

It reports `BLOCKING` / `WRONG` / `GRAMMAR` and exits non-zero on anything
blocking. It skips markdown and test files on purpose — both legitimately
*name* what they guard against, and a checker that cannot tell a rule from a
violation gets switched off.

It audits Solid apps only: an app whose `package.json` depends on
`@fna/bli-custom-app-react` is refused (the React edition is retired; port
it with `/bli-app:from-react`). Every rule id is the React
edition's; only the fixes are spelled in Solid, and three rules are Solid's
own (below).

A `GRAMMAR: type-branch` finding is a **question**, not an accusation: choosing
an icon by resource type is fine, choosing a command or state name by it is the
bug. Look, then say which it is.

It also reads the README's `## App rules on top of the published hints`: an
entry there that does not quote the user's own written request (`> "their
words" — who, YYYY-MM-DD`) is `WRONG: hint-authorization` — it authorizes
nothing, and the deviation it describes still fails `/bli-app:verify`. So is an
entry whose bare name more than one resource of the demo house
(`src/demoHouse.ts`) carries: it must name the one the user meant by its full
address, `Area/Zone/TYPE/Name`.

And whether the app is installable (`WRONG: installable`), judged by the
app's own `@khimo/bli-app-bundle` (`checkSourceInstallable`) on the source
tree — `index.html` and `public/` as the build ships them — so by exactly the
rules `bli-app-bundle` will refuse it by: the icons at their exact
sizes (192, 512, maskable 512, apple-touch 180), a linked manifest's own
icons and fields, and the `pwa` fields (CSS colours, a language tag, an
installable `display`, a `short_name`). A vendored bundler older than 0.3.0
is flagged from `package.json`; with none installed it says it could not
check. Only a quoted `installable` entry under "App rules on top of the
design defaults" exempts it.

And the files a device would keep stale after an update (`WRONG:
fixed-name`, `WRONG: unversioned-url`). The gateway serves everything under
`/apps/<id>/` with a ten-year cache and revalidates only `index.html`, so a
`public/` file other than the four install icons (`icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) and the `icon` `blapp.config.json` declares (exactly what the bundler renames), or a URL built from `BASE_URL` with no
`?v=`, keeps the copy a device loaded first, whatever an update installs.
Import such a file from `src/` (the build names it by its content). Only
`index.html`, `blapp.json` and `CHANGELOG.md` keep their names — the last
only for the admin page of gateways older than `blapp.json`'s `changelog`,
which reads it by that name; the app never does. The changelog, the help and
the icon are named by their content by the bundler; their addresses come
from `apps[]`, or from the `bli-changelog` and `bli-help` metas in
`index.html`.

And content and multiroom done by hand (`WRONG`). Each finding is a rule
the SDK's primitives and plans already apply, and the app loses it by doing
the work itself:

| finding | what it caught | what to use instead |
|---|---|---|
| `hand-wired-content` | `LINK`, `UNLINK`, `EXPAND`, `Expand`, `Link to source by id`, `ADD_ITEM`, `SET_CONTENT_ID`, `BROWSE` or `SEARCH` named in a `command` / `query` / `execute` / `send` / `run` call | `createMultiroom()` plans and actions; `createContentBrowse`, `createContentPlayer`, `createPlayqueue` |
| `origin-substring` | an origin or `sourceUniqueId` compared with `includes`, `indexOf`, `startsWith`, `endsWith`, `match` or `search` (a test for `':'` passes) | `createExperiences()`, or `jidOf(a) === jidOf(b)` |
| `beolink-following` | `INPUT === 'beolink'` read as "following" (it survives UNLINK) | `isFollowingExperience`, the experience's `followers` |
| `provider-allowlist` | `QUEUEABLE_PROVIDERS.has(…)`, or a literal list of providers | `createContentPlayer(renderer).canQueueProvider(provider)` |
| `provider-config-read` (WRONG) | a read of `contentProviderTypes`, a SOURCE's `providerTypes`, or `configuration.providerType` (a key in demo data is not a read) | `createContentProvider(renderer).browseTabs` |
| `content-host-by-hand` (GRAMMAR) | `.has('SEARCH')` / `.includes('BROWSE')`: a product's queries checked by hand, how an app picks another product to search on | the tab's `host`, `canSearch`, `canBrowse` from `browseTabs`; search through the RENDERER's address |
| `content-provider-device` (GRAMMAR) | an app that lists a zone's resources and never names `CONTENT_PROVIDER` / `isStandaloneProvider` | leave it out of every zone or device list: `!isStandaloneProvider(resource)` |
| `page-statuses` | an app that browses content and never draws `unsupported`, `failed` or `needsReauth` | draw each page status as itself (`bli-app:ui`) |

And what a house or room summary offers (`GRAMMAR`, a question: a static
read cannot tell a summary from a device-group card):

| finding | what it caught | what to use instead |
|---|---|---|
| `invented-group-action` (GRAMMAR) | a label that names an action over a group the app made up: "All lights off", "Close all shades", "All music off" (`all` / `every` / `everything` with `off`, `on`, `close`, `open`, `stop`, `down`, `up`, `mute`, `pause`; a state such as "every light is off" is not one) | the house's GLOBAL scenes as published (`index.byType('MACRO')` in the global area, with their hints), genuinely global published resources, and a cameras entry. An invented group action is a scene the installer never made: it runs on the app's guess of what "all" means, and nobody can change it from the gateway. Inside a device-group card the All row is the card rule's own (`bli-app:ui`): that one stands |

And the mistakes a React habit makes in a Solid component, which compile,
run, and draw a value that never changes again (a Solid component runs once;
only what JSX, a memo or an effect reads is tracked):

| finding | level | what it caught | what to do instead |
|---|---|---|---|
| `solid-destructured-props` | `GRAMMAR` | props destructured, in the signature (`function Row({ name })`) or from `props` (`const { name } = props`): copied once, at mount | read `props.name` where it is drawn, or `const name = () => props.name`; `omit` / `merge` keep the reads tracked. Fine only for a prop that never changes |
| `solid-destructured-hook` | `WRONG` | a live getter copied off an SDK primitive (`const { state } = createConnection()`), or anything off a façade (`createDimmer`, `createRenderer` …) | keep the object and read it where it is drawn: `link.state`, `dimmer.level`, `dimmer.setLevel(50)`. Methods and stable parts of a primitive may be destructured (`const { send } = createResourceCommand(a)`) |
| `solid-early-return` | `GRAMMAR` | a component that returns early: it decides once, at mount, and never draws the other branch | one tree, with `<Show when={…} fallback={…}>` (or `<Switch>` / `<Match>`) deciding as the condition changes. Fine only for a condition that cannot change while mounted |

FIXME: the `solid-destructured-props` finding's own `fix` text still says
`splitProps` / `mergeProps` (Solid 1 names); Solid 2.0 spells them `omit` and
`merge`. The audit's text is to be corrected in the shared rule.

And rendering performance: the rules of `bli-app:ui`, "Rendering
performance", that a static read decides. None of them blocks an install;
each is a slow or janky screen on a TV or an old panel, which no desktop run
shows. Each finding's `why` names its public source.

| finding | level | what it caught | what to do instead |
|---|---|---|---|
| `animated-paint-property` | `WRONG` | a `@keyframes` animating `box-shadow`, a size or a position: repainted every frame for as long as it runs | draw the ring or glow on a `::after` and animate its `opacity`; move with `transform` |
| `animated-paint-property` | `GRAMMAR` | a `transition` of one of those (or `all`): repainted for its duration | transition `transform` and `opacity`; a press's brief `filter` is fine |
| `persistent-will-change` | `WRONG` | `will-change` on `*` or on a selector that holds at rest | none, or on the interaction's own state: `:hover`, `:focus`, `:focus-within`, `:focus-visible`, `:active`, `.is-*`, `[data-intent]`, `[data-dragging]`, `[data-pressed]`; `[aria-busy\|pressed\|expanded\|selected\|checked="true"]`; `[data-state="open\|active\|dragging\|pressed\|checked\|selected\|expanded\|on"]`, with `=`, `~=` or `\|=` and one of those values. Inside `:is()`/`:where()` (and a nested rule under a selector list) every argument must be a state. Bare presence of those aria or data-state attributes, another value (`[data-intent="pending"]`), `^=`, `*=`, `$=`, anything in `:not()`, and any other attribute (`[data-nav]`, `[aria-label]`) hold at rest |
| `missing-tier-css` | `WRONG` | a blur, `backdrop-filter` or infinite animation, and no `[data-tier]` rule anywhere | the tier contract (`references/performance.md`) |
| `timer-while-hidden` | `WRONG` | `setInterval` in a module that never looks at `document.hidden` / `visibilitychange` | pause while hidden, one tick on return |
| `unsized-image` | `GRAMMAR` | an `<img>` with no `width` and `height`, class or style (a rule on its parent may size it: look) | a size box, `decoding="async"`, art at the size shown |
| `blank-loading-state` | `WRONG` | a `<BliApp>` or `<BliProvider waitForIndex>` whose `fallback` draws nothing (`null`; `BliApp` with no `fallback` is fine: it draws `BliStartupNotice`); `GRAMMAR` for a `<Loading>` boundary with no fallback, or a component returning `null` while it loads (an ancestor may draw the skeleton) | a skeleton of the app's frame: `<Loading fallback={<RowsSkeleton />}>` |
| `no-device-profile` | `WRONG` | the entry module (the one `index.html` loads) never calls `applyDeviceProfile` before `render()`, or a module it imports renders as it is imported (imports run before the entry's own lines) | `src/entry.ts`, no JSX: `import '@khimo/bli-app/polyfills'`, `applyDeviceProfile(document.documentElement)`, then `start(root)` from `main.tsx`, which calls `render()` |
| `unvirtualized-long-list` | `GRAMMAR` | a list from `createContentBrowse`, `createPlayqueue` or `createDataQuery` drawn whole (`<For each={…items}>`), and no virtualizer in the app (`@tanstack/solid-virtual` does not count: it is Solid 1 only) | `createVirtualizer` from `@khimo/bli-app/virtual` (over `@tanstack/virtual-core`), if the list can pass about 100 rows: the focused row rendered last |
| `missing-build-target` | `WRONG` | `vite.config` with no `build.target`, or one above `chrome68` / `es2017` | `build: { target: 'chrome68' }` |

`dom-size` (Lighthouse's limits: a warning above 800 nodes, an error above
1,400) needs the running page: `/bli-app:verify`'s performance step
reports it, at every viewport.

`animated-paint-property` lets one thing through on purpose: a press's
brief `filter` transition, which measured no costlier than a transform-only
press. A colour transition is asked about at any length: measured, 150 ms
cost as much as 600 ms, 2-3x an instant change. It reads the `transition`
shorthand and its longhands (`-webkit-` too) as CSS cascades them, a later
`transition-duration` winning, and skips a zero duration, `none` and the
CSS-wide keywords. The first time in an item is its duration, as CSS
defines it: a `var()` or `calc()` there makes the duration unknown (asked
about) and a literal after it the delay. Only a literal under 1 ms is
skipped (`0s`, or the reduced-motion `0.01ms`); a time it cannot read, or
none given, is asked about, and a `transition-duration` alone transitions
`all`. It walks `@media`, `@supports`, `@layer`, `@container`, `@scope`,
`@starting-style` and native nesting (`&`). For a colour,
change it at once, or cross-fade it where a smooth change matters: the
recipe in `bli-app:ui` → `references/performance.md` §6, "A smooth
colour change" (measured close to an instant change).

What these rules cannot see, so read for it: styles set from script (a
`style` object, CSS-in-JS); a timer started through an alias
(`const tick = setInterval`); a `vite.config` that builds its options in a
function or merges another file (`target` imported or computed is asked
about, never judged); a single quote in JSX text on the same line as an
`<img>` (the line may then be read as a string); `<img>` in `.html`
files.

## 2. The things a regex cannot see

Read for these yourself, or hand the panel to the `bli-app:reviewer` agent:

- **Does anything fetch before the session is verified?** The cold-start check
  must make no request at all — it reads the `whoami` cookie.
- **Is a command result checked for zero executions?** `e OK c <msg> 0` is a
  failure, and the SDK rejects on it — so the question is whether the panel
  *catches* and reports it, or swallows it.
- **Is any success message claimed for a loop that could fail per item?**
- **Are permitted values resolved from the document or a data query**, or
  hardcoded?
- **Does the dev proxy list match the CSP exactly** — no more, and no less?
- **Is `/blob/` used everywhere and `/a/blob/` nowhere**, including in any
  string built at runtime?
- **Does every resource follow its published `hints`** (`bli-app:publishing`
  §6)? Confirm asks first, with no "Asks first" label on the control; `notOnScenesView`
  keeps it off the scenes view; `cam` puts it beside the camera; `compact` is
  compact. Any departure needs a quoted entry in the README — no entry, a
  finding. `/bli-app:verify` proves `confirm` in the browser; the placement hints
  are for you to check against the screens.
- **Content and multiroom, as a person meets them.** Does an unsupported
  provider show its own state, never "Nothing found"? Does an add that
  queued nothing say so, and is nothing shown as "done" on the
  acknowledgement alone? Is a leader never offered Standby as "leave"? Are
  only join and bring-in targets whose plan is available listed, each
  disabled control with the plan's reason? See `bli-app:renderers`,
  "Who can link with whom", and `references/content-routing.md`, "Queued or
  tuned".
- **The house and the rooms, as published.** Does the house bar offer only
  the house's global scenes as published (with their hints), genuinely
  global published resources and a cameras entry, never an invented group
  action? Does each camera view show a bubble, operable in place, for every
  resource marked On camera view for that camera's room? Does every
  device-group card follow the template's one rule (`src/deviceGroups.ts`):
  at most 5 rows, All included, one dimension per card? `bli-app:ui`.
- **Solid 2.0 idiom only**: nothing read outside tracking, no `.map` in JSX
  where `<For>` belongs, no `className` or camelCase attributes, no object
  refs, no React shapes, names or compatibility aliases. Hand the panel to
  `bli-app:reviewer` for the full list.

## 3. Prove it, if you can

The cheapest real proof is the network panel of a browser pointed at the
installed app — every blocked request appears there as a CSP violation and
nowhere else. Failing that, the three curls in `/bli-app:dev` prove the dev
proxy is not more permissive than the policy.

## Report

Findings most severe first, each with `file:line` and **the failure a user
would see** — "the panel installs and renders blank" is worth more than "the
polyfill is enabled". End with a plain verdict: **safe to install**, or **not**,
and what has to change.

If the panel is clean, say so in one line and do not pad it.
