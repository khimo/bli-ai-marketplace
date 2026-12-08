# Installing bli-app

For **Claude Code** or **Codex**, on **macOS**, **Windows** and **Linux**.

1. [Requirements](#1-requirements)
2. [Install your agent](#2-install-your-agent)
3. [Unpack the archive (only without GitHub)](#3-unpack-the-archive-only-without-github)
4. [Install the plugin](#4-install-the-plugin)
5. [Create your first panel](#5-create-your-first-panel)
6. [Claude Code and Codex differences](#6-claude-code-and-codex-differences)
7. [Updating](#7-updating)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Requirements

| | |
|---|---|
| **Node.js 22.12 or newer** (an LTS release such as 22 or 24; Solid's compiler needs it) | download from <https://nodejs.org/en/download> |
| **npm** | included with Node.js |
| **Claude Code** or **Codex** | see §2 |
| Internet access to the public npm registry | for Solid, Vite and the test tools |
| *Optional:* a BeoLiving Intelligence gateway on your network | panels also run against a mocked house |
| *Windows, Claude Code only:* **Git for Windows** (recommended) | `winget install --id Git.Git -e --source winget`, or <https://git-scm.com/install/windows> |

Check Node.js:

```
node -v      # v22.12.0 or higher
npm -v
```

---

## 2. Install your agent

You need one of the two.

### Claude Code

Full instructions: <https://code.claude.com/docs/en/setup>

| system | command |
|---|---|
| macOS, Linux, WSL | `curl -fsSL https://claude.ai/install.sh \| bash` |
| Windows PowerShell | `irm https://claude.ai/install.ps1 \| iex` |
| Windows CMD | `curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd` |
| Homebrew | `brew install --cask claude-code` |
| WinGet | `winget install Anthropic.ClaudeCode` |

Check it with `claude --version`, and sign in by running `claude`.

### Codex

Full instructions: <https://learn.chatgpt.com/docs/codex/cli.md>

| system | command |
|---|---|
| macOS, Linux | `curl -fsSL https://chatgpt.com/codex/install.sh \| sh` |
| Windows PowerShell | `powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 \| iex"` |
| npm | `npm install -g @openai/codex` |
| Homebrew | `brew install --cask codex` |

Run `codex` once to sign in. On Windows, if the native install gives you
trouble, install Codex inside WSL2 and follow the Linux instructions there.

---

## 3. Unpack the archive (only without GitHub)

The marketplace lives on GitHub, at <https://github.com/khimo/bli-ai-marketplace>,
and §4 installs it from there: skip this section unless you were given an
archive instead (no access to GitHub from your machine, or a release not
published there).

The release comes as `bli-ai-marketplace-<version>.zip` and
`bli-ai-marketplace-<version>.tar.gz`, with identical contents. Use either.

Unpack it somewhere **permanent** — your agent reads the plugin from this
folder, so don't leave it in a folder that gets cleaned up.

**macOS / Linux**

```bash
mkdir -p ~/bli
unzip bli-ai-marketplace-<version>.zip -d ~/bli
# or
tar -xzf bli-ai-marketplace-<version>.tar.gz -C ~/bli
```

**Windows (PowerShell)**

```powershell
Expand-Archive -Path bli-ai-marketplace-<version>.zip -DestinationPath $HOME\bli
```

or right-click the `.zip` → *Extract All…*.

You now have a folder named `bli-ai-marketplace`. Below, `<dir>` is its full
path, for example:

- macOS: `/Users/<you>/bli/bli-ai-marketplace`
- Linux: `/home/<you>/bli/bli-ai-marketplace`
- Windows: `C:\Users\<you>\bli\bli-ai-marketplace`

If you received a `.sha256` file, you can check the download first:
`sha256sum -c bli-ai-marketplace-<version>.sha256` on Linux,
`shasum -a 256 -c bli-ai-marketplace-<version>.sha256` on macOS.

---

## 4. Install the plugin


### Claude Code

```bash
claude plugin marketplace add khimo/bli-ai-marketplace
claude plugin install bli-app@bli-ai-marketplace
```

From an unpacked archive (§3), add `<dir>` instead:
`claude plugin marketplace add <dir>`.

Restart Claude Code. `claude plugin list` shows
`bli-app@bli-ai-marketplace` as enabled.

### Codex

```bash
codex plugin marketplace add https://github.com/khimo/bli-ai-marketplace
codex plugin add bli-app@bli-ai-marketplace
```

From an unpacked archive (§3), add `<dir>` instead:
`codex plugin marketplace add <dir>`.

Start a new Codex session. `codex plugin list` shows
`bli-app@bli-ai-marketplace  installed, enabled`.

---

## 5. Create your first panel

Open your agent in an **empty** directory.

**Claude Code**

```
/bli-app:new my-panel "My Panel"
```

The first word is the app id — the panel will live at `/apps/my-panel/` on
the gateway — and the rest is its display name.

For a **TV app**, operated with the TV's remote, add `--tv`:

```
/bli-app:new --tv my-tv "My TV"
```

**Codex**

```
$bli-app:new my-panel "My Panel"
```

(or pick `bli-app:new` from `/skills`, or ask in words: *"Create a new
BeoLiving Intelligence Custom App called my-panel, using the bli-app
plugin"*). For a TV app: `$bli-app:new --tv my-tv "My TV"`.

The agent creates the project, adds the SDK to its `vendor/` folder, installs
the dependencies, and runs the tests, type check, build and packaging.

### Run it

```bash
cd my-panel
npm run dev
```

Open `http://localhost:<port>/demo.html` to use the panel against a mocked
house — no gateway needed.

To connect to a real gateway, set `BLI_BOX` to its address:

| shell | command |
|---|---|
| macOS / Linux | `BLI_BOX=192.0.2.20 npm run dev` |
| Windows PowerShell | `$env:BLI_BOX = "192.0.2.20"; npm run dev` |
| Windows CMD | `set BLI_BOX=192.0.2.20 && npm run dev` |

then open `http://localhost:<port>/` and sign in with a gateway account.

### Keep `vendor/` in version control

Commit the panel's `vendor/` folder together with `package.json` and
`package-lock.json`. It holds the SDK, so the panel installs on any machine —
even one without the plugin.

### Install it on a gateway

```bash
npm run bundle
```

writes `dist-blapp/<id>-<version>.blapp`. In the gateway's admin panel, go to
**Interfaces → Custom apps → +** and upload it. The panel is then at
`http://<gateway>/apps/<id>/`.

---

## 6. Claude Code and Codex differences

| | Claude Code | Codex |
|---|---|---|
| Skills | yes | yes |
| Workflows | `/bli-app:new` and so on | `$bli-app:new` and so on, or pick one from `/skills`; asking in words works too |
| Review agents | yes | the agent does the review itself |

The workflows:

| workflow | what it does |
|---|---|
| `bli-app:new` | create a panel; `--tv` for a TV app |
| `bli-app:update` | update a panel's SDK to the version in the plugin |
| `bli-app:dev` | run a panel, against a gateway or the mocked house |
| `bli-app:check` | everything that must pass before shipping |
| `bli-app:verify` | open the panel in a browser at several sizes and check it |
| `bli-app:audit` | check the panel only uses what an installed app may reach |
| `bli-app:check-installed` | check the panel as installed on a gateway |
| `bli-app:port` | plan moving an existing panel onto this SDK |
| `bli-app:from-react` | move a React custom app to Solid, beside the original |
| `bli-app:parity` | compare a ported panel with its original |
| `bli-app:eject` | copy one of the kit's components and its CSS into the panel, to change it there |

**Codex and npm:** Codex's sandbox may refuse to let npm write to its default
cache. Approve the request when Codex asks, or install with
`npm install --cache ./.npm-cache`.

---

## 7. Updating

The plugin and your panels are updated separately.

### 1. Update the plugin

Installed from an archive (§3)? First delete the old `bli-ai-marketplace`
folder and unpack the new release in the same place. Then, either way:

**Claude Code**

```bash
claude plugin marketplace update bli-ai-marketplace
claude plugin update bli-app@bli-ai-marketplace
```

and restart Claude Code.

**Codex**

```bash
codex plugin add bli-app@bli-ai-marketplace
```

and start a new session.


<!-- old-names: the move off the SDK's 5.x package names has to name them -->
### From 5.x to 6.0.0

The plugin keeps its name, so update it as above. 6.0.0 renamed the SDK's
packages (`@fna/bli-custom-app-solid` is now `@khimo/bli-app`, and so on:
the table is in `plugins/bli-app/CHANGELOG.md`, 6.0.0), so then run
**`/bli-app:update`** (Codex: `$bli-app:update`) in each app, as below: it
moves the app's imports, configs, `package.json` and vendored tarballs to the
new names, removes the old registry line from its `.npmrc`, and prints every
file it changes.
<!-- /old-names -->

<!-- old-names: the move from the Solid plugin's 4.x name has to name it -->
### From `bli-app-sdk` (4.x) to `bli-app` (5.0.0)

5.0.0 renamed the plugin and gave everything in it a short name under it:
`/bli-app-sdk:bli-app-new` is now `/bli-app:new`, `bli-app-sdk-update` is
`/bli-app:update`, `bli-app-port-to-solid` is `/bli-app:from-react`, and the
skills are `bli-app:ui`, `bli-app:tv`, … Every workflow is now a skill, so
Codex has them too (`$bli-app:new`). To your agent it is a new plugin:

**Claude Code**

```bash
claude plugin marketplace update bli-ai-marketplace
claude plugin uninstall bli-app-sdk@bli-ai-marketplace
claude plugin install bli-app@bli-ai-marketplace
```

**Codex**

```bash
codex plugin remove bli-app-sdk@bli-ai-marketplace
codex plugin add bli-app@bli-ai-marketplace
```

Then update each app as below (`/bli-app:update`): it moves what the app's
README and CLAUDE.md say to the new names, printing every file it changes.
The full table is in `plugins/bli-app/CHANGELOG.md`, 5.0.0.

### From `bli-custom-app-solid` (1.0.0)

The Solid plugin's 1.0.0 name (`/custom-app-new` and so on, now
`/bli-app:new`): to your agent it is a new plugin, not an update. After unpacking the new release:

**Claude Code**

```bash
claude plugin marketplace update bli-ai-marketplace
claude plugin uninstall bli-custom-app-solid@bli-ai-marketplace
claude plugin install bli-app@bli-ai-marketplace
```

and restart Claude Code.

**Codex**

```bash
codex plugin remove bli-custom-app-solid@bli-ai-marketplace
codex plugin add bli-app@bli-ai-marketplace
```

and start a new session. Then update each app as below: the same command
moves what its README and CLAUDE.md say to the new names, printing every
file it changes.
<!-- /old-names -->

### From the React plugin (`bli-custom-app-sdk`)

The React edition is retired: this release no longer carries it, and it gets
no further updates. Install the Solid plugin beside it (§4), then move each
app:

- **Claude Code:** `/bli-app:from-react <app-dir>`
- **Codex:** `$bli-app:from-react <app-dir>`

The Solid app is written beside the React one, never over it, and checked
against it. Once you no longer need it, remove the old plugin:
`claude plugin uninstall bli-custom-app-sdk@bli-ai-marketplace` (Codex:
`codex plugin remove bli-custom-app-sdk@bli-ai-marketplace`).

### 2. Update each panel

A panel keeps its own copy of the SDK, so updating the plugin does not change
it. In each panel:

- **Claude Code:** `/bli-app:update`
- **Codex:** `$bli-app:update`

This shows what will change, replaces the SDK, reinstalls and re-runs the
tests. Commit `vendor/` and `package-lock.json` afterwards.

What changed in each release: `plugins/bli-app/CHANGELOG.md`.

---

## 8. Troubleshooting

| problem | fix |
|---|---|
| `bootstrap: NODE TOO OLD` / `bli-app:verify: Node … is too old` | install Node.js 22.12 or newer (§1); `nvm use 22` |
| `bootstrap: SDK NOT AVAILABLE` | the plugin folder is incomplete — unpack the release archive again |
| `npm install` asks for a login or fails on `@khimo/...` | in the panel, run `node <dir>/plugins/bli-app/scripts/vendor-sdk.mjs .` and then `npm install` |
| `npm run bundle`: *homepage "" must be a full http:// or https:// web address* | in `blapp.config.json`, delete `homepage` or set a full URL |
| the dev server says *no gateway: set BLI_BOX* | expected without a gateway — use `/demo.html`, or set `BLI_BOX` (§5) |
| the panel installs on the gateway but shows a blank page | run the `bli-app:check` workflow |
| `npm audit` reports issues | they are in the development tools; `npm audit --omit=dev` checks what the panel ships. Don't run `npm audit fix --force` — it upgrades major versions the template is not set up for |

When asking for help, include the contents of `<dir>/VERSION`, the output of
`node <dir>/plugins/bli-app/scripts/bootstrap.mjs`, your agent's version
(`claude --version` or `codex --version`), and what you ran.
