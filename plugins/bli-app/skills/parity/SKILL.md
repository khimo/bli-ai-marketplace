---
name: parity
description: Compare a ported BLI panel against the original, element by element, by fanning out parity checkers over slices
argument-hint: "[original path] [port path]"
allowed-tools: Bash, Read, Grep, Glob, Agent, Skill, AskUserQuestion
---

Prove a port matches what it replaced.

Targets: **$ARGUMENTS** — the original, then the port. Ask if either is
missing.

## 1. Slice it

Read both trees first and divide the UI into **5–6 slices that do not
overlap**. A good default:

1. header and layout shell
2. the primary tile and its controls
3. the secondary tile / list column
4. content browsing and any add/save flow
5. dialogs, alerts, selectors, overlays
6. design tokens and theming — colours, type, spacing, every `@keyframes`

Name the exact files in each slice, for both trees. A checker given "compare
the UI" will wander; one given eleven file paths will not.

## 2. Fan out

One `bli-app:parity-checker` agent per slice, **in parallel** — one message, several
Agent calls. Each prompt must carry:

- the two roots and the exact file list for that slice;
- **what is deliberate**, listed explicitly, so it comes back as
  `OK-BY-DESIGN` instead of as a defect. Read the port's own `CLAUDE.md` or
  README for this — a well-done port records its divergences;
- a cap on findings, most important first;
- an instruction to say explicitly where the port is **better** or fixes a real
  bug in the original.

For slice 4, and for any slice with multiroom controls, list as deliberate
the cases where the port follows the SDK's rules and the original took a
shortcut:
- fewer join or bring-in targets, since only targets whose `createMultiroom()`
  plan is available are offered (their published `multiroomTypes` share a
  type);
- no Standby-as-leave on a leader;
- "Not available on this product" or "Could not load" where the original
  said "Nothing found";
- no "added" where nothing was queued (back to rest, a `[bli]` log line);
- "Add to queue" where `canQueueProvider` says so.

Triage these as **Keep**. Never **Restore** one: that puts back a link the
gateway refuses, or a success that did not happen.

**A framework port** (a React app on `@fna/bli-custom-app-react` ported to
Solid, `/bli-app:from-react`): the two trees share
the model layer and differ in every component, so compare **behaviour**,
never code shape. A `useX` that became `createX`, a `.map` that became
`<For>`, a `className` that became `class`, an early return that became
`<Show>`: none of these is a finding. What is: a screen, a control, a label,
a state, a gesture or a timing that differs. **Device adaptation included**:
give one slice (or a seventh) the entry's `applyDeviceProfile` before the
first render, the Effects setting, the `[data-tier]` / `[data-motion]` CSS,
the skeletons (never a blank loading state), the virtualized long lists
with the focused row kept, the timers that stop while hidden, press
feedback and the in-flight intent on every action control. A port that
drops any of these is a regression even when every screen looks the same
on a desktop.

Tell them to check whether the original code is even **live** before comparing:
a surprising amount of a mature app is dead, and a component nothing renders is
not a parity gap.

## 3. Triage what comes back

Do not act on the reports as a list. Sort them:

- **Restore** — a behaviour a user would miss: a gesture, a guard rail, a label
  that says which of several identical rows is the live one.
- **Fix** — something the port does that is simply wrong.
- **Keep** — a deliberate divergence, or a place the port is right and the
  original was wrong. Write down which, and why.
- **Ignore** — formatting, file layout, or a difference nobody can see.

Expect false positives. A checker comparing against dead code, or flagging a
documented decision, is normal — say so and move on rather than "fixing" it.

## 4. Then close it out

Write the restores test-first, run `/bli-app:check`, and **record the remaining
deliberate differences** in the port's own notes with the reason for each.
Otherwise the next parity run reports them all over again.
