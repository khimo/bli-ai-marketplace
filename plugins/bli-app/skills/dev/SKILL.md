---
name: dev
description: Run a BLI panel in development — against a real gateway, or against the mocked house — and prove the proxy end to end
argument-hint: "[gateway address | mock]"
allowed-tools: Bash, Read, Skill
---

Start the panel and prove it is actually talking to what you think it is.

Target: **$ARGUMENTS** — a gateway address, or the word `mock` for the house
that needs no gateway. Empty means: ask, or use `BLI_BOX` if it is already set.

Load the `bli-app:running` skill.

## Mocked

```bash
npm run dev            # or: npm run <panel-script>
```

There is no hot reload: `bliSolid()` compiles with Solid's own compiler, and
a saved change reloads the page. It serves Solid's development build (its
diagnostics in the console); the build ships the production one.

Then confirm `http://localhost:<port>/demo.html` returns 200 and report that
URL. No gateway, no credentials, no network. If the panel has no `demo.html`,
say so — and offer to add one, because a panel that cannot be looked at without
a gateway cannot be reviewed, demoed or handed over.

## Against a gateway

```bash
BLI_BOX=<address> npm run dev
```

Then run these three checks and read them out. They need no credentials, and
they separate "the panel is broken" from "the proxy is broken" from "the box is
unreachable" in about five seconds:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:<port>/
curl -s -D - -o /dev/null http://localhost:<port>/blgwpservices.json
curl -s -D - -o /dev/null -H "Connection: Upgrade" -H "Upgrade: websocket" \
     -H "Sec-WebSocket-Version: 13" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
     http://localhost:<port>/ws/hip
```

Expected, and what each failure means:

| check | good | bad |
|---|---|---|
| `/` | `200` | anything else — the dev server is not up |
| `/blgwpservices.json` | `401` **with `Server: lighttpd`** | a Vite HTML page or 404 ⇒ the path is not in the proxy allowlist; a hang or 502 ⇒ wrong address, or the box is unreachable |
| `/ws/hip` | `401` with `WWW-Authenticate: X-Basic` and `Server: BeoLivingIntelligence` | anything else ⇒ the upgrade is not reaching the gateway. Check `changeOrigin` **and** `headers.Origin` — the gateway refuses an upgrade whose `Origin` host differs from `Host`, and that is its only CSRF defence |

A 401 on the last two is **correct** before sign-in. `X-Basic` is a scheme
browsers do not recognise, which is exactly why the page does not hang behind a
credential dialog.

Sanity-check the box directly if either fails:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' http://<address>/blgwpservices.json   # expect 401
```

## Then

Report the URL, the three results, and — if the user has not signed in yet —
that the sign-in dialog is `BliApp`'s and will appear on load. Do **not** ask
for or handle credentials yourself; if you need the user to sign in or to fetch
something authenticated, tell them to run it with `!` so it stays out of the
conversation.

If the panel is running and something still misbehaves, the next step is almost
never the proxy: it is `bli-app:renderers` (a product that declares
different names) or `bli-app:ui` (something that looks broken and is a CSS
rule that does not apply).
