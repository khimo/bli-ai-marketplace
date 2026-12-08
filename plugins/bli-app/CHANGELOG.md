# Changelog

## 6.1.0 (2026-12-08)

**The licence is proprietary.** The SDK, the plugin and their documentation
are © Khimo, all rights reserved. You may build custom apps for BeoLiving
Intelligence with them and ship the SDK inside those apps; see `LICENSE`,
which every package now carries.

**The assistant queues.** A second `channel.turn()` in a session no longer
rejects as `busy`: it waits its place and goes out when the ones before it
end. New on a turn: `onWaiting`, `onStart`, and `focus`, the view it was
asked on, which the session is moved to before the turn is sent.
`channel.cancel` takes a waiting turn back unsent (it rejects as
`cancelled`). An app that kept its own queue in front of the channel still
works; one that showed `busy` to the user can drop that.

**New recipe, `assistant-chat.md`** (the `ui` skill): the chat's queue, and
the devices an answer changed, shown by what was changed and by what each
device declares, for every resource type.

Packages: core 2.5.1, engine 1.4.0, SDK 1.3.0, kit 0.1.1, bundler 0.6.1.
Core, kit and bundler change only their licence. Nothing in an app has to be
edited: run `/bli-app:update`.

## 6.0.0 (2026-12-05)

<!-- old-names: what 6.0.0 renames has to be named -->
**The SDK's packages are `@khimo/bli-app*`.** Same code, same versions, new
names; the bundler's binary is `bli-app-bundle`:

| 5.x | 6.0.0 |
|---|---|
| `@fna/bli-custom-app-solid` | `@khimo/bli-app` |
| `@fna/bli-custom-app-engine` | `@khimo/bli-app-engine` |
| `@fna/bli-custom-app-core` | `@khimo/bli-app-core` |
| `@fna/bli-custom-app-kit` | `@khimo/bli-app-kit` |
| `@fna/bli-custom-app-bundle` | `@khimo/bli-app-bundle` |
| `vendor/fna-bli-custom-app-<name>-<v>.tgz` | `vendor/khimo-bli-app[-<name>]-<v>.tgz` |
| `mk-bli-custom-app-bundle` | `bli-app-bundle` |

Subpaths keep their names (`@khimo/bli-app/auth`, `/core`, `/mock`,
`/mockup`, `/vite`, `/virtual`, `/polyfills`; `@khimo/bli-app-kit/assistant`).
The plugin, its workflows, skills and agents keep the 5.0.0 names.
<!-- /old-names -->

### From 5.x to 6.0.0

Update the plugin (INSTALL.md §7), then in each app run
**`/bli-app:update`** (Codex: `$bli-app:update`). <!-- old-names: what the update moves -->It moves the app to the
new names and prints every file it changes: the imports in `src/` and
`test/` (`vi.mock` too), `vite.config` (`@fna/bli-custom-app-solid/vite`
and the regular expressions the 5.x templates wrote, `/@fna\//`),
`package.json` (dependencies, overrides, the `bundle` script), the
tarballs in `vendor/`, and the `@fna:registry` line of an `.npmrc`.<!-- /old-names --> A
release named under an old name is history and stays as written; anything
it cannot rename safely is listed for you. Then `npm install`, and commit
`vendor/`, `package.json` and `package-lock.json` together.
`/bli-app:audit` flags an import still on an old name.

### No registry

The packages are published to no npm registry: they ship in this plugin's
`vendor/` and each app vendors them, as before. Nothing in the plugin or
the marketplace names an internal server any more, and the marketplace is
installed from GitHub: `claude plugin marketplace add khimo/bli-ai-marketplace`
(Codex: `codex plugin marketplace add https://github.com/khimo/bli-ai-marketplace`),
or from an unpacked archive as before.

### Shipped minified

The SDK's packages and the plugin's own scripts ship minified, with no
source maps: no comments, no `src/`, every module still its own file with
the same imports and exports, and the same syntax (nothing is lowered or
raised). The pure annotations stay, so an app's build still tree-shakes,
and the type declarations (`.d.ts`, with their documentation) stay too.
`@khimo/bli-app-kit` keeps its readable `src/`, which `/bli-app:eject`
copies a component from. Skills, agents and templates are as before.

### React removed

The React edition is gone from the SDK and the marketplace: the React
package, its plugin and its examples. A React app is ported with
`/bli-app:from-react`; the plugin's scripts refuse to work on one.

### The SDK it carries

`@khimo/bli-app` 1.2.0, `@khimo/bli-app-engine` 1.3.0,
`@khimo/bli-app-core` 2.5.0, `@khimo/bli-app-kit` 0.1.0,
`@khimo/bli-app-bundle` 0.6.0.

- **Engine 1.3.0: the assistant channel, protocol v2**, on the published
  `/ws/assistant`: `AssistantChannel` (sessions, one turn at a time, turns
  checked against the gateway's limits before anything is sent, media
  turns), `readReply` / `readActions` for what comes back, `parseDisplay`
  for its display blocks. The mock gateway and bli-mockup answer it with a
  scripted assistant (`createMockAssistant` in `./testing`).
- **`@khimo/bli-app` 1.2.0: media capture** for those turns:
  `prepareImage` (scaled and encoded to fit a turn), `pickImage`,
  `createCameraCapture` and `createAudioClip` (a clip recorded and sent as
  media, never speech recognition), with the frame-size helpers
  (`fitsMediaFrame`, `maxClipBytes`, …).

### Also

- **The agent may run the checks itself again.** 5.0.0 made every workflow
  user-only in Claude Code, so an agent could no longer run `/bli-app:verify`
  (or `check`, `audit`, `dev`, `parity`, `check-installed`) as a step, and
  said "I'm not allowed to start /bli-app:verify myself". Only `new`,
  `update`, `port`, `from-react` and `eject` wait for you now.

## 5.0.0 (2026-12-04)

<!-- old-names: what 5.0.0 renames has to be named -->
**The plugin is `bli-app`, and everything in it has a short name under it:**
`/bli-app:new`, `/bli-app:update`, the `bli-app:ui` skill. 4.x showed every
entry twice (`/bli-app-sdk:bli-app-new`, `bli-app-sdk:bli-custom-app-ui`).

**Every workflow is a skill**, so Codex has them too: Codex loads a plugin's
skills and ignores its commands, so on 4.x a Codex user had none of the
workflows. In Claude Code each runs only when you call it
(`disable-model-invocation`); in Codex call it with `$bli-app:new` or pick it
from `/skills`.

To your agent it is a new plugin: uninstall `bli-app-sdk@bli-ai-marketplace`,
install `bli-app@bli-ai-marketplace` (INSTALL.md §7), then run
`/bli-app:update` in each app: it also moves what the app's README and
CLAUDE.md say to the new names, and prints every file it changes. Package
names (`@fna/bli-custom-app-*`) and script files do not change.
<!-- /old-names -->

<!-- old-names: the 5.0.0 table has to name what it renames -->
| 4.x | 5.0.0 |
|---|---|
| plugin `bli-app-sdk` | plugin `bli-app` |
| `/bli-app-new` | `/bli-app:new` |
| `/bli-app-dev` | `/bli-app:dev` |
| `/bli-app-check` | `/bli-app:check` |
| `/bli-app-check-installed` | `/bli-app:check-installed` |
| `/bli-app-verify` | `/bli-app:verify` |
| `/bli-app-audit` | `/bli-app:audit` |
| `/bli-app-sdk-update` | `/bli-app:update` |
| `/bli-app-port` | `/bli-app:port` |
| `/bli-app-port-to-solid` | `/bli-app:from-react` |
| `/bli-app-parity` | `/bli-app:parity` |
| `/bli-app-kit-copy` (unreleased) | `/bli-app:eject` |
| skill `bli-custom-app-development` | `bli-app:rules` |
| skill `bli-custom-app-solid-sdk` | `bli-app:sdk` |
| skill `bli-custom-app-ui` | `bli-app:ui` |
| skill `bli-custom-app-tv` | `bli-app:tv` |
| skill `bli-custom-app-testing` | `bli-app:testing` |
| skill `bli-custom-app-running` | `bli-app:running` |
| skill `bli-custom-app-resources` | `bli-app:resources` |
| skill `bli-publishing-document` | `bli-app:publishing` |
| skill `bli-renderer-dialects` | `bli-app:renderers` |
| skill `bli-custom-app-port-to-solid` | `bli-app:react-to-solid` |
| agent `bli-custom-app-solid-builder` | `bli-app:builder` |
| agent `bli-custom-app-solid-reviewer` | `bli-app:reviewer` |
| agent `bli-custom-app-parity-checker` | `bli-app:parity-checker` |
<!-- /old-names -->

Also new in 5.0.0:

- The SDK it carries: `@fna/bli-custom-app-solid` 1.1.1 (its source maps
  name their sources relatively: 1.1.0 carried the build machine's paths)
  and the kit below; core 2.5.0, engine 1.2.0 and bundle 0.6.0 unchanged.
- **The kit, `@fna/bli-custom-app-kit` 0.1.0, opt-in.** Components and their
  CSS with the bliAppLight look, themed by CSS custom properties; the first is
  the assistant's typing indicator (`TypingDots` from
  `@fna/bli-custom-app-kit/assistant`, styles in
  `@fna/bli-custom-app-kit/assistant.css`). Its texts are English until the
  app overrides them: `setKitStrings({ typing: () => t('chat.typing') })`.
  The plugin carries it; a new panel names it in `package.json`, and
  `/bli-app:update` gives it to an existing panel only when the panel names
  it (`"@fna/bli-custom-app-kit": "__VENDORED__"`).
- **`/bli-app:eject <Component>`** copies one of the kit's components and
  its CSS into the panel (`src/kit/<Component>/`), its imports of the rest of
  the kit pointed at the package, to change it freely there.

## 4.0.1 (2026-12-04)

The SDK it carries: `@fna/bli-custom-app-engine` 1.2.0 and
`@fna/bli-custom-app-solid` 1.1.0 (core 2.5.0 and bundle 0.6.0 unchanged).

- `index.assistant`: where the gateway's assistant channel is, from the
  publishing document, or `undefined` while the assistant is off or this
  user may not use it. An app shows its assistant only when it is there, and
  follows it being switched on or off without a reload.
- `index.resourceById(id)` and `index.zoneById(id)`: a device or a room by
  its published id, a number or a numeric string. The assistant names them by
  id; a command address is not always the HIP address.

Update each app with `/bli-app-sdk-update`.

## 4.0.0 (2026-12-03)

The Solid plugin is now **`bli-app-sdk`**, and its commands are named the
same way: `/bli-app-new`, `/bli-app-verify`, … (or
`/bli-app-sdk:bli-app-new` with the plugin's prefix). Nothing else changes:
the same skills, agents, templates and scripts, and the same SDK
(`@fna/bli-custom-app-core` 2.5.0, `-engine` 1.1.0, `-solid` 1.0.0, `-bundle`
0.6.0, whose package names stay).

To your agent it is a new plugin: install `bli-app-sdk@bli-ai-marketplace`
and uninstall the 1.0.0 one (INSTALL.md §7).
`/bli-app-sdk-update` in each app also moves what the app's README and
CLAUDE.md say to the new names, and prints every file it changes.

<!-- old-names: the 4.0.0 table has to name what it renames -->
| 1.0.0 | 4.0.0 |
|---|---|
| plugin `bli-custom-app-solid` | plugin `bli-app-sdk` |
| `custom-app-new` | `bli-app-new` |
| `custom-app-dev` | `bli-app-dev` |
| `custom-app-check` | `bli-app-check` |
| `custom-app-check-installed` | `bli-app-check-installed` |
| `custom-app-verify` | `bli-app-verify` |
| `custom-app-audit` | `bli-app-audit` |
| `custom-app-sdk-update` | `bli-app-sdk-update` |
| `custom-app-port` | `bli-app-port` |
| `custom-app-port-to-solid` | `bli-app-port-to-solid` |
| `custom-app-parity` | `bli-app-parity` |
<!-- /old-names -->

`bli-app-sdk` was this marketplace's plugin before 3.0.0 (the React edition,
last 2.0.3), so 4.0.0 is above every release made under that name. An install
that still has that old plugin gets this one as its update: the Solid edition,
which refuses a React app and points to `/bli-app-port-to-solid` for it.

## 1.0.0 (2026-12-03)

The first release of the Solid edition, and from now on the only one: the
React edition (`bli-custom-app-sdk`, `@fna/bli-custom-app-react`) is retired
and gets no further releases. Move a React custom app with
`/bli-custom-app-solid:custom-app-port-to-solid`.

Carries `@fna/bli-custom-app-core` 2.5.0, `@fna/bli-custom-app-engine` 1.1.0,
`@fna/bli-custom-app-solid` 1.0.0 and `@fna/bli-custom-app-bundle` 0.6.0.

Build BeoLiving Intelligence Custom
Apps on `@fna/bli-custom-app-solid` (Solid 2.0), or port a React custom app
to it. The SDK is in `vendor/` (`vendor/MANIFEST.json` names the versions). Node.js 22.12 or newer.

**Workflows** (`/bli-custom-app-solid:<name>`)

- The React plugin's workflows, for a Solid app: `custom-app-new` (`--tv`),
  `custom-app-sdk-update`, `custom-app-dev`, `custom-app-check`,
  `custom-app-audit`, `custom-app-verify`, `custom-app-check-installed`,
  `custom-app-port`, `custom-app-parity`. The rule engine, verify, tv-verify
  and apply-tv are the same code as the React plugin's, acting on a Solid
  app; run on a React app, each refuses and names `bli-custom-app-sdk`.
- **`custom-app-port-to-solid`**: reads a React custom app and writes its
  Solid edition beside it — the name map and the shape rule, the model layer
  unchanged, the device adaptation kept (the entry's `applyDeviceProfile`,
  the Effects setting, the tier CSS, the skeletons, virtualization), the
  tests ported first, then parity, verify at every viewport, and performance
  at `data-tier` high and low on both apps.

**Audit** — the same rules as the React edition, with the detectors that
differ where Solid's syntax does (the entry's `render()`, the virtualizer, a
blank `<Loading>`), and three of Solid's own: `solid-destructured-props`,
`solid-destructured-hook` (a live getter destructured off an SDK primitive)
and `solid-early-return`. Also `invented-group-action`: a house or room
summary that offers an action the house does not publish ("All lights off",
"Close all shades").

**Skills**

- Shared with the React edition, in Solid's names: `bli-custom-app-development`,
  `bli-publishing-document`, `bli-custom-app-resources`,
  `bli-renderer-dialects`, `bli-custom-app-running`, `bli-custom-app-ui`
  (with `references/performance.md` for Solid, and the recipes under
  `references/recipes/`), `bli-custom-app-testing`, `bli-custom-app-tv`.
- `bli-custom-app-solid-sdk`: the primitives (`references/primitives.md`),
  the façades, packaging.
- `bli-custom-app-port-to-solid`: the React-to-Solid map
  (`references/react-to-solid.md`), the traps, the parity judgement, the
  device-adaptation checklist.

**The design rules the templates and the agents keep**: sign-out in every
app; installable; elegant press feedback on every action control; the
published hints followed by default (Confirm, On camera view, Compact, the
views); every viewport; Chrome 68 for a TV; visual first with optimistic
intent, done only when confirmed; the device starts at the full tier and
steps down only on measured frames; measured wins only; a house or room
summary shows the published global scenes, never an invented group action;
a camera view carries a bubble for each of its room's On camera view
resources; a device-group card follows the one rule of `src/deviceGroups.ts`.

**Command outcomes are logged, not shown** (the owner, 2026-12-02: "move that
message to the log, making it not visual to the user, and in the log also
reporting what condition was unmet"; "remove that last run label … not a
label"). A command that does not reach its target returns its control to what
the product reports and writes one `[bli]` console line: the product and its
address, the command, refused (the gateway's reason) or timed out (after how
long), each expected field against the last reported value. No "Did not run",
"Did not move", "did not change" or "Nothing was queued" label, no error chip,
no status line, no "Last run" caption. Changed in `bli-custom-app-ui` (§0d,
§0e, §7), the SDK primitives' and play-queue references, the testing skill,
the reviewer and parity agents, `custom-app-new`, `-parity` and `-port`, the
TV template's scene tile (its test now spies on the log), apply-tv's notes and
the acceptance panel's Interaction stage. Still visible: sign-in and session
errors, the lost link to the gateway, a content page that could not load (with
its Retry), and the assistant's own replies.

**No "Asks first" label** (the owner, 2026-12-02: "the ASK FIRST label
should disappear, i will realize that there is a confirmation needed once i
press it"). A resource with `confirm` still asks before it runs; its control
no longer says so in words, a badge or an icon, and neither does any label
whose only job is to describe what pressing will do next. Changed in
`bli-custom-app-ui` §0c, `bli-custom-app-tv`, `bli-publishing-document` §6,
`custom-app-audit`, the reviewer agent, and both templates (the panel's
resource row, the TV scene tile) with their tests.

**A set's mixed state as a pie** (the owner, 2026-12-02: "love the pi thing!
… is a great concept"). A control acting on a set whose members differ —
colours, on/off, modes — draws its mark as a pie: a slice per distinct state,
as wide as its share, clockwise from the top, an SVG (no conic-gradient on
Chrome 68). `bli-custom-app-ui` → `references/recipes/state-pie.md`, with the
geometry to copy and its tests.

**Glass over a picture is dark glass** (the owner, 2026-12-02: "terrible
when the back image is white … do that effect reusable"). Every bar or bubble
over imagery shares one effect with a dark base: a blur that dims the picture,
never lightens it, and a darker flat tint on Chrome 68 and the low tier.
`bli-custom-app-ui` → `references/recipes/glass-over-image.md`.

**The assistant button has one spot** (the owner, 2026-12-02: "the
assistant icon should be … in the very same spot of the viewport across the
whole ui"). Where an app has an assistant, its button sits on the same point
of the viewport on every screen, at the same size; bars make room for it
instead of carrying it, and a full-screen layer keeps it floating there.
`bli-custom-app-ui` §0 states the rule for both editions;
`references/recipes/assistant-one-spot.md` has the Solid shape and the check.

**Agents**: `bli-custom-app-solid-builder` (test-first, Solid 2.0 idiom),
`bli-custom-app-solid-reviewer` (the shared passes plus Solid's own),
`bli-custom-app-parity-checker` (a framework port compares behaviour, device
adaptation included).
