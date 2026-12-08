---
name: update
disable-model-invocation: true
description: Bring a panel's vendored SDK up to the version this plugin carries — every package together, then prove it still works
argument-hint: "[panel-dir]"
allowed-tools: Bash, Read, Edit
---

Update the SDK inside a panel to the one this copy of the plugin carries.

<!-- old-names: the move off the SDK's names before 6.0.0 has to name them -->
Target: **$ARGUMENTS** — the panel directory (default: the current one). It
must have a `package.json` that depends on `@khimo/bli-app`, or on
`@fna/bli-custom-app-solid`, its name before 6.0.0 (the app is then moved to
the new names too: below). An app on `@fna/bli-custom-app-react` is refused:
the React edition is retired, so port it with `/bli-app:from-react`.

**An app made with plugin 5.x** (6.0.0 renamed the SDK's packages:
`@fna/bli-custom-app-solid` is `@khimo/bli-app`, `-engine`, `-core`, `-kit`
and `-bundle` are `@khimo/bli-app-<name>`, the binary
`mk-bli-custom-app-bundle` is `bli-app-bundle`) is moved by the same steps.
`vendor-sdk.mjs` renames every import and specifier in its sources, tests and
configs (`vite.config.ts`, `vitest.config.ts`, the regular expressions in
them too), its `package.json` entries, overrides and `bundle` script, swaps
the `fna-bli-custom-app-*.tgz` tarballs in `vendor/` for the
`khimo-bli-app-*.tgz` ones, and removes the `@fna:registry` line from its
`.npmrc` (the SDK comes from no registry now; an auth token there is left,
and only its line number is printed — never print the file). A mention it
cannot rename safely (a template string building a name) is listed on every
run: change it by hand. Afterwards `/bli-app:audit` flags any import
left on an old name.
<!-- /old-names -->

The plugin ships the SDK as tarballs; a panel holds its own copy in
`vendor/`. Updating the plugin does **not** touch any panel — this command
is the step that does.

## Steps

1. **See what would change**, and show the user:

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-sdk.mjs <panel-dir> --check
   ```

   Exit 0 means the panel's SDK is already current: say so, skip step 3, and
   still do step 3a — an app whose SDK is current may lack what the templates
   gained since it was made (What's new, the in-flight look, the icons).
   Exit 10 means there are changes: the SDK's; for an app made on older names
   (a 5.x app: the SDK's packages before 6.0.0) every file it would move to
   the new names, and its `.npmrc` registry line; a `CHANGELOG.md` to seed
   when the app has none; and a `HELP.md` to seed or declare (below). Whatever the exit, it lists — every run —
   history an earlier migration (plugin 3.0.1) renamed into a release that
   never existed (`@fna/bli-custom-app-core 2.0.1`, published as
   `@fna/bli-webapp-core 2.0.1`), with the name to put back: do it by hand.

2. **Read the plugin's `CHANGELOG.md`** for every release between the panel's
   current SDK versions and the new ones, and tell the user anything marked as
   a behaviour or API change before applying it.

3. **Apply**, from a clean working tree if the panel is a git repository
   (warn and ask first if `git status` is dirty):

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/vendor-sdk.mjs <panel-dir>
   cd <panel-dir> && npm install
   ```

   **A `CHANGELOG.md`, always.** `@khimo/bli-app-bundle` 0.5.0 refuses
   to build an app without a `## <version>` entry, with text under it, for
   the version `blapp.config.json` names. `vendor-sdk.mjs` seeds one when
   the app has none — the panel template's introduction, then
   `## <version>` and `- First release with a changelog.` — and never
   rewrites one the app has: when it lacks the entry, it prints the heading
   to write. Ask the user what this version changed, for the people who use
   the app, and put it under the heading.

   **A help file, always.** `@khimo/bli-app-bundle` 0.6.0 refuses to
   build an app whose `blapp.config.json` names no `"help"`, or names one
   that is not there, is not Markdown or is a `README.md` (the developer's
   file, read for the app's rules). `vendor-sdk.mjs` seeds `HELP.md` from the
   panel template — the TV template's for an app declaring `"remote"` — and
   declares `"help": "HELP.md"` when the app has none, declares a `HELP.md`
   the app has but does not name, and never rewrites one. In a TV app,
   `apply-tv --upgrade` replaces a `HELP.md` that is still the panel
   template's, untouched (as `vendor-sdk.mjs` seeded it before 3.2.3), with
   the TV one, and says so; one line of the author's in it and it is kept. Fill in the seeded one with the user — what the app is, which
   bundle, how to install it, the resources to create, signing in and out,
   what it follows, and on a TV — for the people who install and use it.
   The bundle ships it as `help.<hash>.md` and writes that name as `help`
   in `blapp.json`; it also always writes the `icon` the gateway's admin
   page shows (the app's `icons/icon-192.png` unless `"icon"` says
   otherwise), under a name carrying its content. The changelog ships the
   same way, as `changelog.<hash>.md` named by `changelog` in `blapp.json`,
   and the bundler writes `<meta name="bli-changelog">` and
   `<meta name="bli-help">` into `index.html` for gateways that publish
   neither. It also still ships the same text as `CHANGELOG.md`, for one
   reader: the admin page of gateways older than the `changelog` key, which
   reads it by that name. An app whose What's new fetches `./CHANGELOG.md`
   keeps the copy a device read first (the gateway caches it for ten
   years): bring in the template's `src/whatsNew.ts` (step 3a). Bundle 0.6.0
   also refuses a description over 200 bytes (`é` counts two), and any file other than
   `index.html`, `blapp.json` and `CHANGELOG.md` whose name carries no
   content hash
   (typically something in `public/`, or a `README.md` left in the build):
   `bli-app:sdk` → `references/packaging.md`, "The gateway's cache".

   **Solid itself, by hand.** `vendor-sdk.mjs` moves the `@khimo/` packages
   (core, the engine, Solid, the bundler, and the kit when the app names it:
   it is opt-in) and nothing else. `solid-js` and `@solidjs/web` are exact-pinned
   peers of `@khimo/bli-app`, and the app must install exactly
   the versions the new SDK names: after the install, read
   `peerDependencies` in `node_modules/@khimo/bli-app/package.json`
   and, if they moved, set `solid-js` and `@solidjs/web` in the app's
   `package.json` to those exact versions (no `^`), `@solidjs/compiler` to the
   version the SDK depends on, and `npm install` again; `npm ls solid-js
   @solidjs/web` must then show one copy of each. Two Solids are two reactive
   systems, and the panel draws once and freezes. FIXME: `vendor-sdk.mjs`
   should move these pins itself.

3a. **Adopt what the templates gained since the panel was made.** Compare the
   panel with `${CLAUDE_PLUGIN_ROOT}/templates/panel/` (and `templates/tv/`
   for a TV panel) and bring over, in the panel's own style, what it lacks.
   The plugin's CHANGELOG names what each release added; the list a Solid
   app is held to today:

   - **The entry** (`no-device-profile`): `src/entry.ts`, with no JSX, is what
     `index.html` loads. It imports `@khimo/bli-app/polyfills`
     first, then `applyDeviceProfile` from `@khimo/bli-app/core`,
     then `start` from `main.tsx`; calls `applyDeviceProfile(
     document.documentElement)`, then `start(root)`. `main.tsx` only defines
     `start()`, which calls `render()`: a module that renders as it is
     imported renders before the profile is applied.
   - **bli-mockup** in `vite.config.ts`: `bliMockup({ document, initial,
     users, termsRequired, hls })` from `@khimo/bli-app/mockup`,
     installed when no `BLI_BOX` is set, with the template's `hls`,
     `mediamtx` and `blobs` lines as they are. `npm run dev` and
     `/bli-app:verify` both need it. `bliSolid()` from
     `@khimo/bli-app/vite` in both `vite.config.ts` and
     `vitest.config.ts`, and the vitest config's `development` and `browser`
     conditions and `server.deps.inline` as the template has them.
   - **A sign-out** — `onSignOut` on `Panel`, wired from `useSession()` in a
     `SignedIn` wrapper inside `BliApp` — unless the user asked for none.
   - **Keep me signed in.** The SDK's own sign-in form offers it by itself.
     An app with its own sign-in screen (every TV panel's `TvSignIn`) shows
     the switch: `auth.keepSignedIn` / `auth.setKeepSignedIn()`, as the
     template's `SessionScreens.tsx` does, and a TV panel passes
     `keepSignedIn` to `BliApp`.
   - **Playwright** as a dev dependency: `npm i -D playwright@~1.63.0`.
   - **TV panels:** run
     `node ${CLAUDE_PLUGIN_ROOT}/scripts/apply-tv.mjs <panel-dir> --upgrade`
     after step 3. **Helpers** (`focus.ts`, `keepAwake.ts`, its clips and
     their test, the icon renderer) are the plugin's: a copy the plugin
     shipped is replaced; one the app edited is **KEPT**, with the template
     beside it as `<file>.template`, and the output says so. Move the app's
     change into its own files, then copy the `.template` over and delete
     it. **Everything else** (`hints.ts`, `press.ts`, `LiveCamera`,
     `legacy.ts`, the session screens, the sign-out mark, What's new, and
     their tests) is added when missing and never replaced; a differing one
     gets a `.template` beside it to merge by hand. It adds the `tv.css`
     sections the app lacks, written in the app's own tokens (a section it
     cannot rewrite is not added, and the token is named), and prints what
     to wire in `App.tsx`, which is the app's. The keep-awake clip plays
     under the app: `html`, `body` and `#root` must paint an opaque
     background.
   - **What's new**: `src/whatsNew.ts`, `src/env.d.ts`, `src/panel/WhatsNew.tsx`
     (`src/tv/WhatsNew.tsx` for a TV) and their tests, the `APP_VERSION`
     define in both configs, and in the app bar, before the sign-out:
     `<WhatsNew appId="<id>" version={import.meta.env.APP_VERSION}
     published={publishedChangelog({ isLoading: bli.isLoadingIndex(), index:
     bli.index }, '<id>')} />`, with `bli` from `useBli()`. Never fetch
     `./CHANGELOG.md` by name in a build.
   - **A HIP log for development** (`src/dev/hipLog.tsx` and
     `test/hipLog.test.tsx`), wired only behind `import.meta.env.DEV`
     (`bli-app:running`).
   - **The installer's hints** (`src/hints.ts`, and the README section
     `## App rules on top of the published hints`): follow every one; where
     the app deviates, ask the user to follow the hint or write their request,
     quoted with who and the date. Never write an entry they did not ask for.
   - **Press feedback** (`bli-app:ui` §0a): `src/press.ts`,
     `createPressFeedback()` first thing in `App` and in `Panel`, and the
     "Press feedback" rules of the template's stylesheet.
   - **A command in flight is drawn** (`bli-app:ui` §0d): `data-intent`
     and `aria-busy="true"` on the control from the press until it is
     confirmed (`createResourceCommand(address).pending`), the `[data-intent]`
     rules of the template's stylesheet, and the in-flight tests on the app's
     own controls.
   - **Installable, always** (`bli-app:sdk` →
     `references/packaging.md`, "Installing"): `scripts/icons.mjs` and
     `icons.d.mts` (the plugin's: replace them), `icon.svg` and
     `test/icons.test.ts` when missing, the `icons` script and the `pwa`
     object in the app's own colours, then `npm run icons`.
   - **A camera shown live is a `LiveCamera`** (`src/media/LiveCamera.tsx`,
     `hls-light.d.ts`, `test/livecamera.test.tsx`, `hls.js` 1.7.4), with a
     bubble over it for every resource the document marks On camera view for
     that camera's room, each operable in place (`bli-app:ui`).
   - **Rendering performance** (`bli-app:ui` and
     `references/performance.md`); run `/bli-app:audit` first: the
     Effects setting (`src/panel/Effects.tsx`), the "Rendering tiers"
     section of the stylesheet (`missing-tier-css`), a skeleton as
     `BliApp`'s `fallback` and under every `<Loading>`
     (`blank-loading-state`), `build.target: 'chrome68'`
     (`missing-build-target`), long lists virtualized with `createVirtualizer`
     from `@khimo/bli-app/virtual` (`unvirtualized-long-list`),
     timers paused while hidden as the TV template's `createTick`
     (`timer-while-hidden`).
   - **Requirement checks written against an older rule must be rewritten**,
     not kept passing; a check never hard-codes a media file name (the
     build names each by its content).

4. **Prove it**: `npm test`, `npm run typecheck`, `npm run build`, and the
   lockfile check from `/bli-app:new` step 4 (every `@khimo/` entry resolves to
   `file:`). A type error after an update is the SDK telling you an API moved —
   fix the panel, do not pin back silently. Then **run `/bli-app:verify`**.

5. **Report** the version changes, test results, and remind the user to commit
   `vendor/`, `package.json` and `package-lock.json` together.

## Do not

- Update one of the SDK's packages on its own.
- Point any spec at `${CLAUDE_PLUGIN_ROOT}`.
- Fetch `@khimo/*` from a registry to "get a newer one".
