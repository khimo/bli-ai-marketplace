---
name: check-installed
description: Compare what a gateway publishes about installed custom apps (apps[] in /blgwpservices.json) with each app's blapp.json — read-only
argument-hint: "[app-dir …]"
allowed-tools: Bash, Read
---

Check that the gateway runs the apps in **$ARGUMENTS** (default: the current
directory) as they declare themselves — above all their `inputs`.

**Why.** The gateway reads an app's `inputs` from its `blapp.json`. Firmware
with the update fix reads them again on every install, an update in place
included. Older firmware may keep what it stored at the first install
(observed on such a gateway; inferred, not proved): an app first installed
without `remote`, then updated to a version that declares it, was still
published without it. A product's **Install Home Control app** setting lists
only apps that declare `remote`, so the TV never offers the app, and nothing
says why.

```bash
node ${CLAUDE_PLUGIN_ROOT}/scripts/custom-app-check-installed.mjs \
     --box <address> --user USER --password PASS <app-dir> [<app-dir> …]
```

Do not ask for the credentials in the conversation: tell the user to run it
with `!` so they stay out of it. It only reads: one `GET /blgwpservices.json`,
nothing else is asked of the gateway, nothing is written. With a document
saved already, `--file <published.json>` reads that instead.

Each app's `blapp.json` is, in this order: the one inside its newest bundle
(`dist-blapp/*.blapp`) — what was installed — then its build's
(`dist/blapp.json`), then `blapp.config.json`. Only the inputs the gateway
knows are compared — `touch`, `pointer`, `remote`, once each, in order — as
it stores them: any other value it ignores, and none known reads as
`pointer`.

| line | meaning |
|---|---|
| `OK` | published with the inputs it declares |
| `MISMATCH` | published with other inputs. **Install the bundle again** (firmware with the update fix reads them again); **on older firmware, remove the app on the gateway (Interfaces → Custom apps) and install it again, same id** |
| `note` | not published (not installed, or not enabled), another version running, or a firmware that publishes no `apps[]` or no `inputs` |

Exits 1 on a mismatch.

Report each app's line, and for a mismatch the way out. Never remove or
install an app on the user's gateway yourself.
