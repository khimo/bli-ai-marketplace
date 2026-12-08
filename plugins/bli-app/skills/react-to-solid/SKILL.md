---
name: react-to-solid
description: Porting a BeoLiving Intelligence Custom App from @fna/bli-custom-app-react to @khimo/bli-app (SolidJS 2.0) — the name map, the shape rule, the traps real ports met, how to judge parity, and the device-adaptation checklist. Use when porting a React custom app to Solid, reviewing such a port, or translating a React snippet, hook or test into the Solid edition.
---

# Porting a React custom app to Solid

A port moves an app that already works on `@fna/bli-custom-app-react` onto
`@khimo/bli-app`, and must come out **behaving the same**, device
adaptation included, while written the way a Solid 2.0 author writes today.
It is not a transliteration: nothing of React's shapes is carried over.

`references/react-to-solid.md` is the map. Read it before writing anything:
the shape rule (§1), every SDK name (§2), every React idiom (§3), the tests
(§4), the traps (§5), parity (§6) and the device-adaptation checklist (§7).

The workflow is `/bli-app:from-react`. This skill
is what that command, the builder and the reviewer judge by.

## What stays, what moves, what is rewritten

| Part of the React app | In the port |
|---|---|
| The model layer: pure functions over the publishing document and live state, their tests | **Untouched**, byte for byte where it imports nothing of React. Engine names are the same in both SDKs (`jidOf`, `experiencesOf`, `joinPlan`, `computeState`, the façades …). |
| `hints.ts`, `deviceGroups.ts`, `whatsNew.ts`, `demoHouse.ts`, captured fixtures | Unchanged. |
| CSS: tokens, layout, the "Rendering tiers" sections | **Byte for byte.** The markup keeps its classes, so the stylesheet keeps working. |
| `index.html`, `blapp.config.json`, `HELP.md`, `CHANGELOG.md`, icons | Kept; the id and name change only when both apps must install side by side (ask). |
| `vite.config.ts`, `vitest.config.ts`, `package.json` | The Solid template's: `bliSolid()`, Solid's conditions, Node 22.12, the vendored Solid SDK. The proxy allowlist is the same list. |
| `main.tsx` | `src/entry.ts` (no JSX) plus a `main.tsx` that exports `start()`. |
| Components, hooks of the app's own | **Rewritten** to the shape rule: `create*` primitives, accessors and getters, `<For>`/`<Show>`/`<Loading>`/`<Errored>`. |
| Tests | Ported case for case, same file names, none weakened (§4 of the map). |

## The shape rule, in five lines

1. A component runs once: read props and SDK getters **where they are drawn**.
2. Never destructure props or a live part of a primitive; never return early.
3. Lists are `<For>`, conditions `<Show>`/`<Switch>`, waits `<Loading>`,
   failures `<Errored>`.
4. `class`, lowercase attributes, `omit`/`merge` for props, element refs.
5. `createEffect(compute, apply)` with the work in `apply` and a returned
   cleanup; `onSettled` after the first paint; `flush()` before scrolling to
   or focusing what a write just drew.

## Parity is behaviour

Compare what the user sees and what the gateway receives, never the code's
shape. Device adaptation is behaviour: a React app without the tier
attributes, the Effects setting, the tier CSS, virtualized long lists or
timers that stop while hidden gains them in the port, and the README records
it. A fix of the original is kept and recorded, never silently.
`/bli-app:parity` fans the comparison out over
slices, with the `bli-app:parity-checker` agent.

## Where the rest is

- The Solid SDK's API in full: `bli-app:sdk`
  (`references/primitives.md`).
- Screens, press feedback, hints, tiers, motion, virtualization:
  `bli-app:ui` (`references/performance.md`).
- Tests over `createMockBli`, `mount`, `settle`, `waitFor`:
  `bli-app:testing`.
- A TV app (remote, Chrome 68, keep-awake): `bli-app:tv`.
- HIP and the publishing document, the only two sources:
  `bli-app:rules`, `bli-app:publishing`.

FIXME: the Solid component package (the L5 families; the kit,
`@khimo/bli-app-kit`, is not it) is not published yet. Until it is, a port keeps the app's own
components; it offers no family.
