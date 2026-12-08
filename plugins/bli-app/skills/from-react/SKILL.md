---
name: from-react
disable-model-invocation: true
description: Port a BLI custom app from @fna/bli-custom-app-react to @khimo/bli-app (SolidJS 2.0), written beside the original — same behaviour, device adaptation kept, divergences recorded
argument-hint: "[path to the React app] [path for the Solid app]"
allowed-tools: Bash, Read, Write, Edit, Grep, Glob, Skill, Agent, AskUserQuestion
---

Port the React custom app at **$ARGUMENTS** onto the Solid edition of the
SDK.

Targets: the first argument is the React app (it depends on
`@fna/bli-custom-app-react`); the second, where the Solid app goes. Without a
second, propose a **sibling** directory named after the original with
`-solid` (`../pool-panel-solid` beside `../pool-panel`) and ask. Refuse a
target inside the React app, the React app itself, or a directory that
already holds a `package.json` or any file besides dot-files.

**The React app is read-only.** Every file of the port is written in the new
directory. Never edit, move, reformat or `npm install` in the original; read
it, and run its own scripts only when its README says they are safe (its
tests, its build into a temporary `--outDir`).

Load `bli-app:react-to-solid` first and read its
`references/react-to-solid.md` in full. Then load `bli-app:rules`,
`bli-app:sdk` and `bli-app:ui`; for a TV app also
`bli-app:tv`; for the tests `bli-app:testing`.

## 1. Inventory the React app

Before designing anything, list:

- every SDK import, by entry (`.`, `./auth`, `./core`, `./mock`,
  `./mockup`), with the files that use it:

  ```bash
  grep -rnoE "from '@fna/bli-custom-app-react[^']*'" <react>/src <react>/test | sort | uniq -c
  grep -rnoE "\buse[A-Z][A-Za-z0-9]+\(" <react>/src | sed 's/.*://' | sort | uniq -c
  ```

- every React idiom with no 1:1 counterpart: `useEffect` (sync or side
  effect?), `useRef` (element or latest value?), `useSyncExternalStore` and
  module stores, `key` remounts, portals, context providers, `StrictMode`
  workarounds;
- the **device adaptation it has and lacks** (map §7): the entry's
  `applyDeviceProfile`, the Effects setting, the tier CSS, skeletons,
  virtualized lists, per-tile reads, timers while hidden, images;
- what is dead (rendered by nothing): not ported, said so in step 9;
- the README's written exceptions ("App rules on top of the published
  hints", "… design defaults"): they carry over verbatim.

Run the React app's tests once and record the count: the port's suite must
not have fewer cases.

## 2. Apply the name map and the shape rule

Scaffold the Solid app from the Solid template with
`/bli-app:new` (`--tv` for a TV app) into the target,
with the same id (or the id the user chose so both install side by side),
then copy the React app's framework-free files over the template's where
they are the app's own. Write the mapping table for this app, before code:
each React name and idiom it uses → its Solid form (map §2, §3), and each
place the shape rule bites (a destructured prop, an early return, a `.map`,
an effect that is really a derivation, an address that must stay an
accessor).

## 3. Leave the model layer untouched

Pure modules over the publishing document and live state (no React import)
are copied byte for byte, with their tests. Engine names are the same in both
SDKs. If one imports React only for a type or a hook, split the pure part out
rather than rewriting it. `src/hints.ts`, `src/deviceGroups.ts`,
`src/whatsNew.ts`, `src/demoHouse.ts` and every captured fixture stay as they
are.

## 4. Rewrite the components

To the shape rule, file for file, keeping the markup and its classes so the
stylesheet still applies. Keep every device-adaptation hook, and add the
ones the React app lacked:

- **`src/entry.ts`, no JSX**: `@khimo/bli-app/polyfills` first
  (then `src/tv/legacy.ts` for a TV app), then
  `applyDeviceProfile(document.documentElement)` from
  `@khimo/bli-app/core`, then `start()` from `main.tsx`, which
  calls `render()`. Nothing renders before the profile;
- **the Effects setting** (`EffectsSetting`, over `createDeviceProfile()`),
  where the React app had it, or in the app's settings or sign-out place;
- **the tier CSS**: the stylesheets' "Rendering tiers" sections, byte for
  byte;
- **skeletons**: `BliApp`'s `fallback` and a fallback on every `<Loading>`;
- **virtualization**: the lists React virtualized, and any that can pass
  about 100 rows, on `createVirtualizer` from
  `@khimo/bli-app/virtual` with `focused`, the focused row
  rendered last (map §5); `@tanstack/virtual-core` replaces
  `@tanstack/react-virtual` in `package.json`;
- **per-tile reads**: each tile reads its own fields in its own JSX;
- **press feedback** (`createPressFeedback()` in every root), sign-out, the
  installable manifest, the published hints: as in the original.

FIXME: the Solid component families (the L5 package; the kit,
`@khimo/bli-app-kit`, is not it) are not published. Do not offer them; keep the app's own components.

`/bli-app:audit` on the port after each screen: the
Solid rules (`solid-destructured-props`, `solid-destructured-hook`,
`solid-early-return`) and the tier rules (`no-device-profile`,
`missing-tier-css`, `unvirtualized-long-list`, `blank-loading-state`,
`timer-while-hidden`) must come back clean, or each finding answered.

## 5. Port the tests

Every React test file gets a Solid file of the same name, case for case
(map §4): `createMockBli` and `mount` (the template's `mountMock`),
`settle()` for `act`, signals the test owns for `rerender`, `fireEvent.input`
for text fields, the template's flushing `fireEvent`. StrictMode double
mounts go; the test's intent stays. No `.skip`, `.todo` or `.only` added, no
case removed: compare the counts with step 1's. Solid's development
diagnostics fail a test (`test/diagnostics.ts`): fix the cause.

Then, in the port: `npm test`, `npm run typecheck`, `npm run build`,
`npm run bundle`.

## 6. Prove parity

Run `/bli-app:parity <react> <solid>`. Tell the
checkers this is a **framework port**: compare behaviour, never shapes, and
device adaptation is behaviour. List as deliberate, from step 1 and step 4,
what the port adds (the tier attributes, the Effects setting, virtualized
lists, timers that stop while hidden) and every recorded fix. Triage as that
command says; restore test-first.

## 7. Verify both apps at every viewport

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/custom-app-verify.mjs <solid> --out <solid>/verify-report
```

Every check at every viewport of the layout matrix; for a TV app also
`tv-verify` (Chrome 68). The React original is verified the same way with
the React plugin's verify workflow (`bli-custom-app-sdk`): this plugin's scripts refuse a React
app. If that plugin is not installed, say so and mark the React side
`NOT RUN` rather than judging it by eye. A check that fails in both apps on
the same step belongs to the original; one that fails only in the port is a
parity defect.

## 8. Measure both, including the tier switch

The performance step of both verify runs (it runs at `data-tier` high and
low, and the startup at the tier the profile chose): compare startup, the
traced motion at each tier, DOM size, scroll frames and the bundle. Report a
difference only where the runs' ranges do not overlap. Check the Effects
setting in the built app: Reduced writes the low tier and reduced motion on
`<html>`, stills every infinite animation, keeps press feedback and the
in-flight cue, and survives a reload; Auto returns. CPU throttling does not
slow the GPU: say that the real TV is the authority.

## 9. Record the divergences in the README

The port's README gets a "Differences from the React app" table: one row per
difference, the React app's behaviour beside the port's, and why (the device
adaptation added; each fix of the original; anything the owner asked for, in
their words with who and the date). Then: what was not ported (dead code),
what is a known gap and what would close it (`FIXME:`), and the test counts
before and after. Without it, the next parity run reports every difference
again, and the next person "fixes" one back.
