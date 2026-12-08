---
name: new
disable-model-invocation: true
description: Scaffold a new BeoLiving Intelligence Custom App (a .blapp) on @khimo/bli-app, wired for both a real gateway and a mocked house
argument-hint: "[--tv] [app-id] [display name]"
allowed-tools: Bash, Read, Write, Edit, Skill, AskUserQuestion
---

Create a new BLI panel.

Target: **$ARGUMENTS** — first word is the app id (kebab-case; it becomes both
`blapp.config.json`'s `id` and the `/apps/<id>/` base), the rest is the display
name. Ask if either is missing.

**`--tv`**, anywhere in the arguments (remove it before reading the id and
name), makes a **TV panel**: operated with a TV remote — arrows, OK, Back —
and running on LG webOS 5 (Chrome 68). Treat a request for "a TV app", "an
app for the TV" or "a Home Control app" the same way.

Load the `bli-app:rules` skill first. Its §0 decides the shape of
everything you are about to write. With `--tv`, load `bli-app:tv` too.

## Steps

0. **Find the SDK first.** A scaffold whose imports resolve to nothing is a
   worse failure than no scaffold.

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/bootstrap.mjs
   ```

   - **VENDORED** → the normal case: a standalone project. The plugin carries
     the SDK; step 2b copies it in. No registry, no token.
   - **MONOREPO** → you are inside the SDK's source checkout: put the panel
     in the workspace's apps directory as a workspace, and use the SDK's
     built `dist` by package name, with no source aliases
     (`bli-app:sdk` → `references/packaging.md`, "Monorepo wiring").
     Skip 2b, and replace the five `__VENDORED__` specs in `package.json`
     with `"*"` so the workspace links resolve them.
   - **NODE TOO OLD** → stop. When a newer Node is installed under nvm,
     bootstrap prints the line that switches to it
     (`export PATH=~/.nvm/versions/node/vX.Y.Z/bin:$PATH`): `nvm use` is a
     shell function and does nothing in a non-interactive shell, so use that
     line for every later command, and tell the user. Otherwise tell them to
     install Node 22.12+ (Solid's compiler and its Vite tooling need it).
   - **NOT AVAILABLE** → this copy of the plugin has no `vendor/`; stop and say
     so. Do not go looking for the SDK elsewhere.

1. **Decide where it lives.** Standalone: a new directory named after the app
   id, wherever the user asked (default: the current directory) — **or the
   directory the user is already in, or named, when it is empty** (dot-files
   such as `.git` or `.claude` aside), whatever its name. A directory called
   `poolPanel` or `Pool Panel` is common; the app id is still kebab-case
   (`pool-panel`) and is what goes into `blapp.config.json`,
   `base` and `package.json` — the directory's name goes nowhere. Ask for the
   id when the user gave none, proposing the directory's name in kebab-case.
   Refuse to write into a directory that already has a `package.json`, or
   any file besides dot-files.

1a. **Ask how it will be operated, before designing any gesture.** Pointer,
   touch, a TV remote — and, for a remote, which: **LG's newer remotes have no
   number keys**, so a "hold 9 to sign out" or a digit shortcut works with a
   keyboard, a keypad or an older remote only. Design anything key-based on
   the arrows, OK and Back, unless the user says the remotes in use have the
   keys (`bli-app:tv`).

2. **Copy the template** from `${CLAUDE_PLUGIN_ROOT}/templates/panel/`
   (including the dot-files), substituting:
   - `__APP_ID__` → the app id, everywhere (`vite.config.ts`, `vitest.config.ts`,
     `blapp.config.json`, `package.json`, `README.md`, `HELP.md`)
   - `__APP_NAME__` → the display name (also in `CHANGELOG.md` and `HELP.md`)
   - `__PORT__` → a free port, 5176 upward

   Leave every `__VENDORED__` spec in `package.json` alone — 2b fills them.

   `CHANGELOG.md` comes with an entry for `0.1.0`: keep it, and if the user
   described what the app does, say it there in a line or two, for the people
   who will use it. The bundler refuses a version with no entry, and ships
   it as `changelog.<hash>.md` (named in `blapp.json` and by the
   `bli-changelog` meta in `index.html`, where What's new finds it): never
   fetch `CHANGELOG.md` by name in a build (the bundle also carries it under
   that name, for older gateways' admin page only, and a device would keep
   its first copy).

   `HELP.md` is the app's help, for the person who installs and uses it —
   never the developer (`blapp.config.json` names it: `"help": "HELP.md"`;
   the bundler refuses an app without one and ships it as `help.<hash>.md`,
   the name it writes in `blapp.json`; link it only through the address the
   gateway publishes in `apps[]`, or the `bli-help` meta in `index.html`). Fill
   in what you know from the user's request — what the app is, the resources
   to create, what it follows — and leave the angle-bracket lines you cannot
   answer for the user, saying so. Delete "On a TV" for an app no TV runs.
   Keep it apart from `README.md`, the developer's file.

   In `blapp.config.json`, set `author` if the user gave one, and add a
   `homepage` only as a full `http(s)://` address — the bundler rejects an
   empty or partial one, so leave the key out rather than writing `""`.

   **Installable, always.** Set `pwa` in `blapp.config.json` to the app's
   look (`short_name` — what a home screen shows under the icon, 12
   characters or fewer reads best — `theme_color`, `background_color`,
   `lang`), and draw the app's artwork in `icon.svg` (the glyph alone,
   transparent around it, inside the central circle) in the design the user
   asked for. Step 4 renders the icons from it. Never drop them: the bundler
   refuses an app without them, unless the user wrote that it must not be
   installable — then record their words as an `installable` entry under
   "App rules on top of the design defaults" (`bli-app:sdk` →
   `references/packaging.md`, "Installing").

2a. **`--tv` only: make it a TV panel**, before installing:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/apply-tv.mjs <panel-dir>
   ```

   It copies `templates/tv/` over the panel (a remote-driven `App.tsx`, the
   entry `src/entry.ts` and `src/main.tsx`, `src/tv/focus.ts` with
   `createRemoteNavigation`, the TV's own sign-in and terms screens
   `src/tv/SessionScreens.tsx`, the sign-out mark `src/tv/SignOut.tsx`, What's
   new `src/tv/WhatsNew.tsx`, the keep-awake clip `src/tv/keepAwake.ts`
   (`createKeepAwake`) + `src/tv/keepawake.mp4` + `.webm`, the app's own
   Chrome 68 shims `src/tv/legacy.ts`, `src/tv/tv.css`, and the TV tests the
   template carries). `legacy.ts` starts empty: what Solid's runtime needs
   beyond Chrome 68 (`globalThis`, `queueMicrotask`, `Array.prototype.flat`,
   `Promise.allSettled`) the SDK's polyfills add, imported first by
   `src/entry.ts`; `legacy.ts` is for what the app itself calls. It
   removes the generic panel's stylesheet, `ResourceRow` and tests, declares
   `"inputs": ["remote"]` and sets `build.target: 'chrome68'`. Do not
   hand-edit those instead: the script checks every edit before writing any.

   Then **restyle the session screens** (`.session*` in `tv.css`) to the look
   the user asked for — they are the first thing a viewer sees. See
   `bli-app:ui` → "The design bar".

2b. **Vendor the SDK into it** (standalone only):

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-sdk.mjs <panel-dir>
   ```

   It copies the five tarballs (core, the engine, `@khimo/bli-app`,
   the kit `@khimo/bli-app-kit` and the bundler) into
   `<panel-dir>/vendor/`, writes `file:` specs, and pins core and the engine
   with `overrides` entries. The kit is opt-in: the template names it, so a
   new app has it; an app that removes it from `package.json` is not given
   it again. `solid-js` and
   `@solidjs/web` are exact pins in the template's `package.json`, the
   versions the SDK peers: keep them exact. Never hand-edit those
   specs, and never point them at `${CLAUDE_PLUGIN_ROOT}`: that path is per
   machine and per plugin version.

3. **Wire it in**, monorepo only:
   - add the directory to the root `package.json` `workspaces`;
   - add its `vitest.config.ts` to the root's vitest workspace (its
     `projects`) — **a project that is not listed is a project whose tests
     nothing runs**;
   - add a root script: `"<id>": "npm run dev --workspace <package-name>"`.

4. **Install and prove it.**
   ```bash
   cd <panel-dir>
   npm install
   npx playwright install chromium   # the browser /bli-app:verify drives, and npm run icons
   npm run icons                  # public/icons/ from icon.svg: the bundle refuses an app without them
   npm test
   npm run typecheck
   npm run build
   npm run bundle                 # proves the .blapp builds too
   ```

   Then confirm nothing came from a registry it should not have: every
   `@khimo/` entry in `package-lock.json` must have a `resolved` starting
   with `file:`.

   ```bash
   node -e "const l=require('./package-lock.json');const bad=Object.entries(l.packages).filter(([k,v])=>k.includes('@khimo/')&&!(v.resolved??'').startsWith('file:')&&!v.link);console.log(bad.length?bad:'ok: SDK is vendored');process.exit(bad.length?1:0)"
   ```

   Initialise git in the panel (`git init`, nothing more) and tell the user
   what to commit: `vendor/` with the lockfile, and `public/icons/`. **Do
   not commit yourself** — not here and not at any later step — unless the
   user asks you to. Leave the changes in the working tree and say so in the
   report.

5. **Seed the demo house from a real gateway if one is reachable.** The
   template ships a synthetic house, and a synthetic document quietly
   disagrees with reality — real gateways publish no `specs` table, and
   NetworkLink products publish no `multiroomId` in configuration. Offer:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/capture-house.mjs \
        --box <address> --user USER --password PASS --out src/demoHouse.ts
   ```

   Do not ask for credentials in the conversation — tell the user to run it
   with `!` so they stay out of it. If no gateway is available, keep the
   synthetic house and say so.

6. **Show it working with no gateway**: `npm run dev` with no `BLI_BOX`
   serves the app against **bli-mockup** — a gateway inside the dev server,
   with the house in `src/demoHouse.ts`. Sign in as **demo / demo**; "Request
   access" is granted at once; every command is echoed back as state.
   Report the URL. See `bli-app:running`. With `--tv`, say how to drive it:
   arrow keys move, Enter is OK, Escape or Backspace is Back.
   There is no hot reload: a saved change reloads the page.

5a. **Plan the screens from the installer's hints.** Before designing, list
   what the house publishes in `hints` (`bli-app:publishing` §6) and
   propose to the user: scenes on the scenes view unless `notOnScenesView`,
   what is "On camera view" beside its camera, Compact ones compact, and every
   Confirm asking first. Follow them all. Depart from one only when the user
   writes that they want it, and then record it, with their words quoted, in
   the README's "App rules on top of the published hints".

5b. **Content and multiroom, if the app has either.** Build them on the
   SDK's primitives and plans, never by hand:
   - **multiroom:**
     - build on `createExperiences()` and `createMultiroom()`;
     - list only the join and bring-in targets whose plan is `available`,
       because two products link only if their published `multiroomTypes`
       share a type;
     - show the plan's `reason` on a disabled control;
     - leave through `leavePlan`, which never offers Standby to a leader;
   - **content:**
     - take the tabs from `createContentProvider(renderer).browseTabs`;
     - browse with `createContentBrowse`, under `<Loading>` and `<Errored>`,
       virtualized with `createVirtualizer` (`@khimo/bli-app/virtual`)
       when it can pass about 100 rows;
     - draw every page status as itself;
     - offer "more" only when `hasMore`;
     - play with `createContentPlayer().play`;
     - offer "Add to queue" only where `canQueueProvider(provider)` is true;
     - report the outcome of a confirmed add: queued; nothing queued back to
       rest with a `[bli]` log line, no label; unverifiable neutral. Never
       "done" on the acknowledgement.

   The rules are in `bli-app:renderers`, "Who can link with whom", and
   `references/content-routing.md`, "Queued or tuned". `/bli-app:audit`
   flags a hand-built command, and verify's `multiroom` step fails an app
   that offers an incompatible target.

6a. **Write the requirement checks**: one `verify/<name>.check.mjs` per thing
   the user asked the app to do (`/bli-app:verify` §1). Build the features,
   test-first, until they pass.

6b. **`--tv` only: check what Chrome 68 lacks at runtime** — the bundle gate
   reads syntax only. Run the grep in `bli-app:tv` §2 on `dist/assets/*.js`
   and report every hit that is neither guarded nor shimmed.

6c. **Self-verify: run `/bli-app:verify`** and loop until every line passes —
   sign-in, HIP, every control, the requirement checks, restart, sign-out,
   the terms, in a browser per declared input (Chrome 68 for a TV). Read the
   screenshots against the design bar. Nothing is "done" before this is
   green.

7. **Tell the user how to point it at a real box**:
   `BLI_BOX=<address> npm run dev` (monorepo: `npm run <id>`).

## Do not

- Ship a control that fires an action without press feedback (`bli-app:ui`
  §0a), unless the user wrote that they want none for it and the README's
  "App rules on top of the design defaults" quotes them.
- Ask first on a resource without `hints.confirm`, or skip the question on one
  with it, or move a resource off the view its hints put it on — unless the
  user wrote that request and the README records it, quoted.
- Ship an app with no way to sign out unless the user asked for that. Every
  template has one (`onSignOut` → the mark in the corner); keep it.
- Add a broad `/a` rule to the proxy. The allowlist is the CSP, endpoint for
  endpoint.
- Enable `build.modulePreload.polyfill`.
- Bump `version` without an entry for it in `CHANGELOG.md`, or drop the
  "What's new" control. The bundler refuses the first; the second hides
  from people what changed.
- Let `base` and `blapp.config.json`'s `id` drift apart.
- Add `solid-js` or `@solidjs/web` as a dependency of any package in
  `packages/` — they are peers; in the app, pin them exactly.
- Write a React shape: no `use*` hooks of your own, no destructured props or
  primitive results, no `.map` in JSX (`<For>`), no `className`, no early
  return in a component (`<Show>`). Solid 2.0 idiom only
  (`bli-app:sdk`).
- Invent a group action in a house or room summary ("all lights off",
  "close all shades"): the house bar shows the house's global scenes as
  published, genuinely global published resources and a cameras entry
  (`/bli-app:audit`'s `invented-group-action`).
- Fetch `@khimo/*` from any registry. The SDK comes from `vendor/` only.
- Write `LINK`, `EXPAND`, `ADD_ITEM`, `SET_CONTENT_ID`, `BROWSE` or `SEARCH`
  into app code, or keep a provider list of your own: the SDK's primitives and
  plans
  decide them from what each product publishes.
- Commit, amend or push on the user's behalf unless they ask. "Commit
  `vendor/`" in this plugin's docs and script output is advice for the user.

## Report

The path, the dev URL, the demo URL, the package name, and the one-line command
for each of: dev against a box, demo with no box, test, build, bundle. The
`/bli-app:verify` result, line by line, and the requirement checks. For a TV
panel, also: that it declares `inputs: ["remote"]`, and what still has to be
tried on the TV itself.
