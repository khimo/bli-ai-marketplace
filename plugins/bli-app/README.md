# bli-app

Build BeoLiving Intelligence Custom Apps — `.blapp` panels on
`@khimo/bli-app`, the Solid 2.0 edition of the SDK, that control the
house over one WebSocket carrying the Home Integration Protocol (HIP). It also
ports an existing React custom app (`@fna/bli-custom-app-react`) to Solid
(`bli-app:from-react`).

Installation: see `INSTALL.md` at the root of the marketplace, in short
`claude plugin marketplace add khimo/bli-ai-marketplace`, then
`claude plugin install bli-app@bli-ai-marketplace` (Codex:
`codex plugin marketplace add https://github.com/khimo/bli-ai-marketplace`,
then `codex plugin add bli-app@bli-ai-marketplace`). It needs Node.js 22.12 or
newer (Solid's compiler and its Vite tooling).

It stands alone: a Solid panel, or a port from React, needs only this
plugin. The React edition is retired and gets no further releases; this
plugin's scripts refuse a React app and say to port it with
`/bli-app:from-react`.

## Start here

**Claude Code**

```
/bli-app:new my-panel "My Panel"
/bli-app:dev mock
```

For a TV, operated with its remote: `/bli-app:new --tv my-tv "My TV"`.

To port a React custom app: `/bli-app:from-react <react-app-dir>`.
The Solid app is written beside the React one, never over it.

**Codex** — the same workflows, as skills: `$bli-app:new my-panel "My Panel"`,
then `$bli-app:dev` (or pick them from `/skills`, or ask in words).

---

## Workflows

Every workflow is a skill. Those that change your project (`new`, `update`,
`port`, `from-react`, `eject`) run in Claude Code only when you call them; the
checks (`check`, `verify`, `audit`, `dev`, `parity`, `check-installed`) the
agent also runs by itself, e.g. `new` ends with `verify`. Claude Code:
`/bli-app:<name>` (`/bli-app:new`). Codex: `$bli-app:<name>`, or pick it from
`/skills`; describing what you want works in both.

| workflow | what it does |
|---|---|
| `bli-app:new` | create a panel that runs against a real gateway and against a mocked house; `--tv` makes it a TV panel |
| `bli-app:update` | update a panel's SDK (and its Solid, at the exact version the SDK pins) to what this plugin carries |
| `bli-app:dev` | run a panel, and check that it reaches the gateway |
| `bli-app:check` | tests, type check, build and packaging checks before shipping |
| `bli-app:audit` | check the panel only uses what an installed app may reach, draws in ways a slow TV can carry, and keeps to Solid's reactivity |
| `bli-app:verify` | the built app in a browser against the mocked house: every requirement, every viewport, the published hints, press feedback, install, and a performance step at `data-tier` high and low |
| `bli-app:check-installed` | read-only: compare what a gateway publishes about installed apps (their `inputs` above all) with each app's `blapp.json` |
| `bli-app:port` | plan moving an existing panel off the model API onto this SDK |
| `bli-app:from-react` | port a React custom app to Solid, beside the original: names, shapes, tests, device adaptation, parity, verify |
| `bli-app:parity` | compare a ported panel with its original, area by area |
| `bli-app:eject` | copy a component of the kit (`@khimo/bli-app-kit`, opt-in components and CSS) into the panel, with its CSS, to change it there |

## Skills

The agent loads these as the work needs them.

| skill | covers |
|---|---|
| `bli-app:rules` | start here: the rules every panel follows, the security policy, the architecture, the workflows |
| `bli-app:sdk` | which primitive or resource façade to use, the shape rule (tracked getters, no destructuring), optimistic updates, packaging |
| `bli-app:publishing` | what `/blgwpservices.json` contains and how to get information out of it |
| `bli-app:resources` | resource types from a panel's point of view, cameras, and the Standard Resource Type specification |
| `bli-app:renderers` | `RENDERER` and the legacy `AV renderer`, multiroom, volume, sources and content |
| `bli-app:ui` | tiles, controls, gestures, layout, accessibility, rendering performance and the recipes |
| `bli-app:testing` | testing with `createMockBli`, `mount` and `settle` |
| `bli-app:running` | running a panel against a real gateway or a mocked house |
| `bli-app:tv` | TV panels: the remote, the Back key, Chrome 68 limits, ten-foot layout |
| `bli-app:react-to-solid` | porting a React custom app: the name map, the shape rule, the traps, the parity judgement, the device-adaptation checklist |

## Agents (Claude Code)

- `bli-app:builder` — implements features test-first, in Solid 2.0 idiom.
- `bli-app:reviewer` — reviews a panel, blocking issues first, Solid's reactivity included.
- `bli-app:parity-checker` — compares a ported panel with its original; for a React-to-Solid port, behaviour and device adaptation.

## Edit check (Claude Code)

After each file edit, a hook warns if the file reaches an endpoint an
installed app is not allowed to use. It only warns; it never blocks. With
both plugins installed, the warning comes twice: one from each.

## Scripts

Run from the plugin folder, or let the agent run them:

```bash
node scripts/bootstrap.mjs               # check Node.js and the bundled SDK
node scripts/vendor-sdk.mjs <panel-dir>  # add or update the SDK in a panel
node scripts/srt.mjs [TYPE]              # look up a Standard Resource Type (no argument: list all)
node scripts/audit.mjs [dir]             # scan a panel for endpoints it may not use, slow drawing, and Solid's traps
node scripts/capture-house.mjs …         # turn a real gateway's document into a demo house
```

`capture-house.mjs` replaces serial numbers, the project name, the installer,
the location and every product id, so the result is safe to commit.

## The SDK

`vendor/` contains the SDK packages — `@khimo/bli-app-core`,
`@khimo/bli-app-engine`, `@khimo/bli-app` and
`@khimo/bli-app-bundle` — and `vendor/MANIFEST.json` lists their
versions. A new panel gets its own copy in `<panel>/vendor/`, installed from
those files — no registry account or token. Commit that folder. Updating the
plugin doesn't change existing panels; run `bli-app:update` in each one.

`solid-js` and `@solidjs/web` are the SDK's peers, at the exact version it
pins: an app installs that version and no other.

## The panel template

A new panel contains:

- an entry module with no JSX (`src/entry.ts`): the SDK's polyfills for
  Chrome 68, the device profile on `<html>`, then the first `render()`;
- a dev server (Vite with the SDK's `bliSolid()` compiler plugin) whose proxy
  allows exactly what the gateway allows an installed app, so a forbidden
  request fails during development; no hot reload: a change reloads the page;
- a generic resource view that shows every state and runs every command of
  any resource type, including ones the panel has no special view for;
- sign-in, the terms, sign-out, press feedback, the Effects setting, What's
  new, and an installable app (manifest and icons);
- a design-token stylesheet with the rendering tiers;
- tests over the SDK's mock session (`createMockBli`);
- `demo.html`, the panel against a mocked house with several product types,
  needing no gateway. It is development-only and never part of the `.blapp`.

## The one rule

A panel gets everything from **HIP** (`/ws/hip`) and **`/blgwpservices.json`**.
The gateway's per-app security policy blocks every other request from an
installed app, so a panel that reaches elsewhere works in development and
stops working once installed. If something isn't available from those two
sources, the panel goes without it.
