# bli-ai-marketplace

Build **BeoLiving Intelligence Custom Apps** with an AI coding agent —
**Claude Code** or **Codex**.

A custom app (a `.blapp`) is a small web page installed on the gateway that
controls the house: lights, scenes, cameras, audio and video. This folder is a
plugin marketplace with one plugin, **`bli-app`**, that teaches your agent
how to build one, and carries everything needed to do it — the SDK included, so
no registry account or token is needed.

You can make two kinds of app:

- **a panel** — for a tablet, a phone or a browser, used by touch or mouse;
- **a TV app** — for a TV, used with its remote (arrows, OK, Back). The
  gateway can make it the app that opens when the remote's *Home Control*
  button is pressed.

---

## Quick start (5 minutes)

You need **Node.js 22.12 or newer** (`node -v`; Solid's compiler needs it) and **Claude Code** or
**Codex** installed. Step-by-step help for both, on macOS, Windows and Linux:
**[INSTALL.md](INSTALL.md)**.

### 1. Install the plugin

**Claude Code**

```bash
claude plugin marketplace add khimo/bli-ai-marketplace
claude plugin install bli-app@bli-ai-marketplace
```

then restart Claude Code.

**Codex**

```bash
codex plugin marketplace add https://github.com/khimo/bli-ai-marketplace
codex plugin add bli-app@bli-ai-marketplace
```

then start a new Codex session.

### 2. …or from an archive

Given this folder as an archive instead? Unpack it somewhere permanent (your
agent reads the plugin from there), for example `~/bli/bli-ai-marketplace`,
and add that folder's full path in place of the GitHub one:
`claude plugin marketplace add <dir>` (Codex: `codex plugin marketplace add <dir>`).

### 3. Create an app

Open your agent in an **empty** directory and ask for one.

| | Claude Code | Codex (or ask in words) |
|---|---|---|
| a panel | `/bli-app:new my-panel "My Panel"` | `$bli-app:new my-panel "My Panel"` |
| a TV app | `/bli-app:new --tv my-tv "My TV"` | `$bli-app:new --tv my-tv "My TV"` |

The first word is the app's id (it will live at `/apps/<id>/` on the gateway),
the rest is its name. The agent creates the project, installs it, and runs its
tests and build. Then describe what you want on screen — *"show the three
front cameras and a button for the garden lights"* — and let it build.

### 4. See it

```bash
cd my-panel
npm run dev
```

- **No gateway needed:** open `http://localhost:<port>/demo.html` — the app
  over a made-up house. For a TV app, use the **arrow keys**, **Enter** (OK)
  and **Escape** (Back).
- **Against your gateway:** `BLI_BOX=<gateway address> npm run dev`, open
  `http://localhost:<port>/` and sign in with a gateway account. (Windows
  PowerShell: `$env:BLI_BOX = "<address>"; npm run dev`.)

### 5. Install it on the gateway

```bash
npm run bundle          # → dist-blapp/<id>-<version>.blapp
```

In the gateway's admin page: **Interfaces → Custom apps → +**, upload the
`.blapp`. The app is then at `http://<gateway>/apps/<id>/`.

For a TV app, open the B&O product's page in the admin, and set **Install
Home Control app** to your app (on gateways that offer that choice).

---

## What is in the plugin

| | |
|---|---|
| **The SDK** | `@khimo/bli-app-core`, `@khimo/bli-app-engine`, `@khimo/bli-app`, `@khimo/bli-app-bundle` and the opt-in kit `@khimo/bli-app-kit`, copied into each new app's `vendor/` |
| **Workflows** | `bli-app:new` (create; `--tv` for a TV), `bli-app:dev` (run), `bli-app:check` (before shipping), `bli-app:verify`, `bli-app:audit`, `bli-app:check-installed`, `bli-app:update`, `bli-app:port`, `bli-app:from-react` (move a React app), `bli-app:parity`, `bli-app:eject` (copy a kit component into the app to change it). Claude Code: `/bli-app:<name>` (`/bli-app:new`). Codex: `$bli-app:<name>`, or pick one from `/skills` |
| **Ten knowledge skills** | `bli-app:sdk`, `:publishing`, `:resources`, `:renderers`, `:ui`, `:tv`, `:testing`, `:running`, `:rules`, `:react-to-solid`, loaded by the agent as it works: the SDK, the publishing document, resource types, renderers and multiroom, panel UI, TV apps, testing, running, the app's development rules, porting a React app to Solid |
| **Templates** | a panel and a TV app, each running against a real gateway or a mocked house |
| **The Standard Resource Type specification** | so the agent can look up any device type |

Details: `plugins/bli-app/README.md`.

## Good to know

- **One rule decides everything:** an installed app talks to the house over
  one WebSocket (HIP) and reads the installation from `/blgwpservices.json`.
  The gateway's security policy blocks everything else, so the plugin keeps
  your app inside that list — and the dev server is just as strict, so a
  mistake shows up while you build, not after you install.
- **Commit your app's `vendor/` folder** with `package.json` and
  `package-lock.json`: it holds the SDK, so the app installs anywhere.
- **TV apps run on LG webOS 5 (Chrome 68).** The build refuses newer
  JavaScript; still, try the app on the TV before calling it done.

## Updating

`claude plugin marketplace update bli-ai-marketplace` (from an archive: first
delete the old folder and unpack the new release in its place) and
`claude plugin update bli-app@bli-ai-marketplace` (Codex:
`codex plugin add bli-app@bli-ai-marketplace`). Each app keeps its own SDK
copy: update it with `/bli-app:update` (Codex: `$bli-app:update`). See INSTALL.md §7.

<!-- old-names: the move off the Solid plugin's 4.x name has to name it -->
**Coming from `bli-app-sdk` (4.x)?** 5.0.0 renamed it to `bli-app`, and its
commands to `/bli-app:new` and so on (`/bli-app-sdk:bli-app-new` was
redundant, and Codex could not see commands at all: every workflow is now a
skill, the same in both agents). It installs as a new plugin: uninstall
`bli-app-sdk@bli-ai-marketplace`, install `bli-app@bli-ai-marketplace`, then
run `/bli-app:update` in each app.
<!-- /old-names -->

<!-- old-names: the move off the Solid plugin's 1.0.0 name has to name it -->
**Coming from `bli-custom-app-solid` (1.0.0)?** Uninstall
`bli-custom-app-solid@bli-ai-marketplace`, install `bli-app@bli-ai-marketplace`,
then run `/bli-app:update` in each app.
INSTALL.md §7 has the commands for both agents.
<!-- /old-names -->

**Coming from the React plugin (`bli-custom-app-sdk`)?** It is retired:
this release no longer carries it, and it gets no further updates. Install
`bli-app@bli-ai-marketplace` beside it, then move each app with
`/bli-app:from-react <app-dir>` (the Solid app is
written beside the React one, never over it). INSTALL.md §7 has the commands.


## Help

[INSTALL.md](INSTALL.md) §8 lists common problems and fixes. When asking for
help, include `VERSION`, the output of
`node <dir>/plugins/bli-app/scripts/bootstrap.mjs`, and your agent's
version.

This release: see `VERSION`. What changed: `plugins/bli-app/CHANGELOG.md`.
**Licence:** proprietary, © Khimo, all rights reserved. You may use the SDK to
build custom apps for BeoLiving Intelligence and ship it inside them; you may
not redistribute it on its own. The terms are in [LICENSE](LICENSE).
