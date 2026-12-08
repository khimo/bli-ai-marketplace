# __APP_NAME__

A BeoLiving Intelligence Custom App built on `@khimo/bli-app`, packaged as a
`.blapp` for the gateway.

It needs Node 22.12 or newer (Solid's compiler and its Vite tooling).

## Commands

```bash
npm run dev                     # http://localhost:__PORT__/  against bli-mockup: sign in as demo / demo
BLI_BOX=<address> npm run dev   # against a real gateway
npm test
npm run typecheck
npm run build
npm run icons                   # public/icons/ from icon.svg (needs Playwright's Chromium)
npm run bundle                  # → dist-blapp/__APP_ID__-0.1.0.blapp
```

On Windows PowerShell, set the gateway with `$env:BLI_BOX = "<address>"; npm run dev`.

To install on a gateway: admin panel → **Interfaces → Custom apps → +**,
upload the `.blapp`, then open `http://<gateway>/apps/__APP_ID__/`.

## Installing it as an app

The app installs on a computer or a phone as an app of its own: its own
window or full screen, its own icon. The bundle carries a web app manifest
and the tags for it, written by `bli-app-bundle` from
`blapp.config.json` — `name`, `description`, and under `pwa` the
`short_name`, `theme_color`, `background_color` and `lang` — and refuses to
build without the icons:

- **`icon.svg`** is the artwork: the glyph alone, transparent around it, kept
  inside the central circle (Android crops the maskable icon to one).
- **`npm run icons`** draws it on a plate of `pwa.background_color` and writes
  the four PNGs into `public/icons/`: 192 and 512 px, a 512 px maskable one,
  and the 180 px apple-touch-icon. Commit them; run it again after changing
  the artwork or the colour (`test/icons.test.ts` fails until you do).

`/bli-app:verify` asks Chromium whether it would install the build, and fails it
if not.

**It needs HTTPS.** Chrome, Edge and Android offer to install only a page
served over HTTPS (or from `localhost`). A gateway reached as
`http://<address>` is not, so there they offer no install. The gateway serves
HTTPS on port 443 only once its device certificate is provisioned; whether a
browser trusts that certificate, and so offers to install over it, has not
been established — try it on the gateway at hand before promising it.

Where it is offered:

| | |
|---|---|
| **Chrome or Edge, computer** | the browser menu's *Install* entry (Chrome: ⋮ → *Cast, save and share*; Edge: ⋯ → *Apps*). It opens in a window of its own and is listed with the computer's apps. |
| **Chrome, Android** | menu ⋮ → *Add to Home screen* → *Install*. |
| **Safari, iPhone and iPad** | Share → *Add to Home Screen*. From iOS 26 it opens in a window of its own, like an installed app (switch Safari's *Open as Web App* off to get a bookmark instead); earlier versions read the manifest's `display` and the `apple-mobile-web-app-capable` tag, both written. From iOS 16.4 Chrome, Edge and Firefox offer it from their Share menu too. |

An app that must not be installable — a kiosk that only ever runs in one
browser, say — is the one exception, and only as the developer's written
request under "App rules on top of the design defaults" below.

## Rules

- **Get everything from HIP (`/ws/hip`) and `/blgwpservices.json`.** An
  installed app may also reach its own directory, `/productDetails.js`, the
  account endpoints `/a/edit/user`, `/a/edit/serviceAgreement` and
  `/a/logout`, and media under `/a/webview`, `/hls` and `/blob` — nothing
  else. The dev proxy in `vite.config.ts` allows exactly that list, so a
  request that would be blocked once installed also fails in development.
  Don't add to it.
- **Keep `base` and the app id in step.** `base` in `vite.config.ts` is
  `/apps/<id>/`, where `<id>` is `id` in `blapp.config.json`.
- **Keep `build.modulePreload.polyfill: false`.** The polyfill is an inline
  script, which the gateway blocks; the panel would show a blank page.
- **Nothing but `index.html`, `blapp.json` and `CHANGELOG.md` ships under
  a fixed name** (`CHANGELOG.md` only for older gateways' admin page, which
  reads it by that name; the app never fetches it).
  The gateway caches every file under `/apps/<id>/` for ten years and
  revalidates only `index.html`, so a device keeps the first copy of any
  other file it loaded. Import files from `src/` (the build names them by
  their content); keep `public/` for the four install icons (`icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`) and the `icon` `blapp.config.json` declares alone (the bundler
  renames exactly those by their content, and refuses anything else there,
  `public/icons/` included). Never point at an icon by its old name
  (`<img src=".../icons/icon-192.png">`): it ships only under the new one,
  and the bundler refuses the build. `CHANGELOG.md` and `HELP.md` also ship as
  `changelog.<hash>.md` and `help.<hash>.md`: find them through `apps[]`, or
  the `bli-changelog` and `bli-help` metas in `index.html`, as
  `src/whatsNew.ts` does.
  `/bli-app:audit` flags anything else.
- **Commit `vendor/`.** It holds the SDK that `package.json` installs from.

## The published hints, and the only exceptions

Every resource is shown as the installer's published hints say (ticked per
scene or button in the gateway admin; `src/hints.ts` reads them): **Confirm**
asks before it runs, **Compact** is drawn compact, **On scenes / camera /
dimmer / shade / thermostat view** decides where it is offered. The app
never departs from one on its own judgement. `/bli-app:verify` fails a control
that asks when its hint does not say so, or runs at once when it does.

The same holds for the design defaults the plugin enforces — every control
that fires an action shows it was pressed (`src/press.ts`), and draws its
command in flight until it is confirmed (`data-intent`, `aria-busy`) — with
exceptions in "App rules on top of the design defaults".

The only exceptions are the app user's **written** requests, one entry each,
below: the resource in **bold** — its published name, or its full address
`Area/Zone/TYPE/Name` when another resource shares the name — the hint in
`code`, what the app does instead, and the user's words quoted with who and the date. An entry
without the quote authorizes nothing. A long quote may wrap over several `>`
lines; who and the date close it.

## App rules on top of the published hints

None: this app follows every published hint.

<!-- One entry per exception, only for a request the user wrote, e.g.:
- **Porton** · `confirm` · asks before it opens, though the gateway does not ask
  > "Porton asks before it opens the gate" — owner, 2026-11-09
-->

## App rules on top of the design defaults

None: every control that fires an action shows it was pressed.

<!-- One entry per exception, only for a request the developer wrote, e.g.:
- **Porton** · `press-feedback` · no press animation: the gate's own light is the feedback
  > "no animation on the Porton button" — owner, 2026-11-09
- **Porton** · `intent` · no in-flight ring: the gate's own light is the feedback
  > "no ring on the Porton button while it runs" — owner, 2026-11-09
- **the app** · `installable` · not installable: it only ever runs on the kiosk
  > "it is a kiosk, nobody installs it" — owner, 2026-11-09
- **the app** · `kiosk` · no controls: it shows the house and sends nothing
  > "it is a picture of the house, there is nothing to press" — owner, 2026-11-09
- **the app** · `sign-out` · signs out by holding OK for three seconds
  > "no sign-out button on screen; holding OK signs out,
  > and the help says so" — owner, 2026-11-09
-->

## Layout

```
icon.svg            the app's artwork; npm run icons renders public/icons/ from it
public/icons/       the installed app's icons (rendered; committed)
scripts/icons.mjs   the renderer, in Playwright's Chromium
src/entry.ts        entry point, no JSX: the SDK's polyfills, applyDeviceProfile() on
                    <html>, then start() from main.tsx, which renders
src/App.tsx         BliApp (session, sign-in, terms) around the panel
src/panel/          the screens; ResourceRow shows any resource type, even unknown ones;
                    Skeleton is the frame shown while the house loads (BliApp's
                    fallback); Effects is the Auto / Full / Reduced setting;
                    Browse is a RENDERER's content: tabs from browseTabs (its
                    own and a standalone CONTENT_PROVIDER's), search, Play,
                    the results virtualized with the focused row rendered last
src/styles.css      design tokens and styles
src/hints.ts        the installer's published hints, read the same way everywhere
src/press.ts        createPressFeedback(): every press shows it was pressed
src/deviceGroups.ts the rows of a device-group card (All, groups, Others), one rule
src/media/          LiveCamera: a camera live — MJPEG at once, HLS once it plays
                    (hls.js loaded only then), snapshots if the MJPEG fails
src/demo.tsx        the panel over the mocked house (development only; demo.html,
                    src/demoEntry.ts)
src/demoHouse.ts    the mocked house: its publishing document and starting state
test/               tests over the SDK's mock session (createMockBli)
verify/             one browser check per requirement, run by /bli-app:verify
vendor/             the SDK packages
```

`demo.html`, `demo.tsx`, `demoEntry.ts` and `demoHouse.ts` are
development-only: they are not part of the build or the `.blapp`. Check with:

```bash
npm run build && ls dist/ && (grep -rl createMockBli dist/ || echo "not in the build")
```

A Solid component runs once: read every prop and every SDK getter where it
is drawn, never copy it into a local first (`/bli-app:audit` asks about
destructured props and early returns, and flags a live getter destructured
off an SDK primitive). There is no hot reload: a change reloads the page.

## Use your own house in the demo

Turn a real gateway's document into `src/demoHouse.ts` (identifiers are
replaced, so it is safe to commit):

```bash
node <plugin>/scripts/capture-house.mjs \
     --box <address> --user USER --password PASS --out src/demoHouse.ts
```

Then edit `INITIAL` in that file to set the starting state — for example one
product playing, one joined to it, and one offline.

## Releasing a new version

Bump `version` (and the name in `out`) in `blapp.config.json`, and add an
entry for it at the top of `CHANGELOG.md` — `## 1.2.0 — 2026-11-10` and what
changed, for the people who use the app. `npm run bundle` refuses a version
the changelog has no entry for. After the update, the app shows the new
entries once ("What's new"), and the app bar's "What's new" shows them all.
A list item (`-` or `1.`) may wrap onto indented lines and stays one item;
`###` subheadings show as lines of their own. A device that remembers no
version (a fresh install, a new browser) shows nothing by itself — nor does
the first update from a version made before What's new, which looks the
same; its control is always there.

## Updating the SDK

`/bli-app:update` (Codex: `$bli-app:update`). Then commit `vendor/` and
`package-lock.json`.

## Before shipping

`/bli-app:audit`, `/bli-app:check` and `/bli-app:verify` (Codex:
`$bli-app:audit`, `$bli-app:check`, `$bli-app:verify`).
