---
name: eject
disable-model-invocation: true
description: Copy one of the kit's components (@khimo/bli-app-kit) into the app, with its CSS, to change it freely there
argument-hint: "<Component> [app-dir]"
allowed-tools: Bash, Read, Edit
---

Copy a component of the kit into the app: **$ARGUMENTS** — the component's
name as the kit exports it (`TypingDots`), then the app directory (default:
the current one).

`@khimo/bli-app-kit` is opt-in: components and their CSS, the
bliAppLight look, themed by CSS custom properties. Import a component as
is while its look and behaviour fit; copy it into the app when they do not,
and the copy is the app's own from then on (a kit update no longer reaches
it).

1. **Check the app has the kit.** Its `package.json` names
   `@khimo/bli-app-kit`, and it is installed. If not, add
   `"@khimo/bli-app-kit": "__VENDORED__"` to `dependencies`, run
   `/bli-app:update`, then `npm install`.

2. **Copy it:**

   ```bash
   node ${CLAUDE_PLUGIN_ROOT}/scripts/kit-copy.mjs <app-dir> <Component>
   ```

   It copies the component's source and its stylesheet from the kit the
   app has installed into `src/kit/<Component>/`, each under a first line
   naming the kit version it came from, and rewrites any import of the rest
   of the kit to the kit's public entry (the copy keeps using the app's one
   kit: the texts set with `setKitStrings` keep reaching it). It prints
   every file it wrote and every import it rewrote. It refuses a name the
   kit does not have (and lists the ones it has), and never overwrites a
   copy the app already has unless given `--force`.

3. **Point the app at the copy,** as the script prints: import the component
   from `./kit/<Component>/<Component>.js`, and import its stylesheet from the
   entry after the kit's own sheet for that area (the later one wins), or
   instead of it when nothing else of that area is used.

4. **Keep the class names** unless the app's `verify/` checks are changed
   with them: the checks key on them.

5. **Prove it:** the app's tests, `npm run typecheck` and `npm run build`
   pass; then `/bli-app:verify`.

Report what was copied, the imports rewritten, and the app's imports you
changed.

## Do not

- Edit the kit inside `node_modules` or `vendor/`: a reinstall undoes it.
- Copy a component by hand from somewhere else: the copy must match the kit
  version the app installed.
- Re-create the kit's texts in the copy: override them once, at start-up,
  with `setKitStrings` (`import { setKitStrings } from '@khimo/bli-app-kit'`).
