---
name: check
description: The release gate for a BLI panel — tests, typecheck, build, dependency guard, and the packaging invariants
allowed-tools: Bash, Read, Skill
---

Run everything that must be green before a panel ships, in the order that
fails fastest.

A standalone panel (the normal case — it has its own `vendor/`), from the
panel's directory:

```bash
npm test                     # vitest
npm run typecheck            # tsc --noEmit, strict
npm run build                # vite build
npm run bundle               # the .blapp
```

**Monorepo only** — a panel inside the SDK's source checkout — from the repo
root instead:

```bash
npm test && npm run typecheck && npm run build
```

and the repository's own dependency check, which reads each package's
built `dist` for an `@khimo/` import it does not declare.

## Then check the things a green suite does not

1. **Did the tests you expected actually run?** Count the test files against
   what the output says. *Standalone:* is the SDK still vendored — every
   `@khimo/` entry in `package-lock.json` resolved from `file:` (see
   `/bli-app:new` step 4)? *Monorepo only:* is the panel's vitest project listed
   in the root's vitest workspace (its `projects`) — a project that is not
   listed sits green and unexecuted.
2. **Does `base` in `vite.config.ts` equal `id` in `blapp.config.json`?**
3. **Is `build.modulePreload.polyfill` still `false`?**
4. **Does the proxy allowlist still match the CSP** — no broad `/a` rule, no
   `/a/edit/` prefix, no `/a/blob/`?
5. **Did the build emit an inline `<script>`?**
   `grep -c '<script>' dist/index.html` should be 0; only `<script type="module"
   src=…>` is allowed.
5a. **Are the Solid peers pinned exactly as the vendored SDK asks?**
   `solid-js` and `@solidjs/web` in `package.json` must be exact versions
   (no `^` or `~`), equal to the `peerDependencies` of
   `node_modules/@khimo/bli-app/package.json`, and
   `@solidjs/compiler` exact too; `npm ls solid-js @solidjs/web` must show
   one copy of each. Two Solids are two reactive systems: a signal written
   in one is never seen by the other, and the panel draws once and freezes.
   `@tanstack/virtual-core` is an app dependency only if the app imports
   `@khimo/bli-app/virtual`. And the entry: `index.html` loads
   `src/entry.ts` (no JSX), which imports
   `@khimo/bli-app/polyfills` first, or Chrome 68 throws on
   `queueMicrotask` before the first paint.
6. **Run `/bli-app:audit`** for the source-level hard-rule scan, including
   its content and multiroom findings (`hand-wired-content`,
   `origin-substring`, `beolink-following`, `provider-allowlist`,
   `page-statuses`, `provider-config-read`, `content-host-by-hand`,
   `content-provider-device`). They are not blocking, but a release that
   carries them offers links the gateway refuses, reads "nothing found"
   for a provider that cannot search on this product, misses a standalone
   provider's tab, searches on another product, or shows a catalogue as a
   device.
   And `invented-group-action` (a house or room summary offering an action
   the house does not publish) and the Solid rules
   (`solid-destructured-props`, `solid-destructured-hook`,
   `solid-early-return`): each is a control or a value that never updates,
   or one the installer cannot change.
7. **Run `/bli-app:verify`** — the built app in a browser per declared input,
   against bli-mockup, with the requirement checks. A release with a red line
   there is not a release.

## Report

State plainly what passed and what did not, with the failing output. If
anything is red, do not describe the rest as "done". If you skipped a step, say
which and why.

If everything is green, report the counts — test files, tests, and the built
bundle size — so the next run has something to compare against.
