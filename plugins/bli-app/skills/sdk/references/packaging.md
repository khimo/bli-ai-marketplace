# Packaging, installing, shipping

## Consuming the SDK

Four packages, plus Solid itself:

| package | consumed as |
|---|---|
| `@khimo/bli-app-core` | HTTP and auth. Arrives as a dependency of the Solid package. |
| `@khimo/bli-app-engine` | the framework-free engine: HIP, the publishing document, typed resources, the content protocol, the device profile, bli-mockup. Arrives as a dependency of the Solid package, which re-exports it, name for name, from `.` and as `@khimo/bli-app/core`. |
| `@khimo/bli-app` | the SDK an app imports |
| `@khimo/bli-app-bundle` | the `.blapp` builder — a dev dependency, ships a binary |
| `solid-js`, `@solidjs/web` | **peers**, pinned exactly: `2.0.4`. The app depends on them, at the version the SDK names |

An app imports `@khimo/bli-app` and its subpaths and nothing else
of the SDK: every name the engine has, the Solid package exports under the
same name.

| subpath | what | runs in |
|---|---|---|
| `.` | the primitives and the engine | the page |
| `./auth` | `BliApp`, sign-in, terms, `useSession`, `BliStartupNotice` | the page |
| `./core` | the engine alone, no Solid: the entry module's `applyDeviceProfile` | the page, a worker, Node |
| `./polyfills` | what Solid needs on Chrome 68; a side effect, imported first | the page |
| `./virtual` | `createVirtualizer` | the page; needs `@tanstack/virtual-core` |
| `./mock` | `createMockBli`, `mount`, `cleanup`, `settle`, `waitFor` | tests (jsdom); needs `@testing-library/dom` |
| `./mockup` | `bliMockup()`, a gateway in the dev server | Node (`vite.config.ts`) |
| `./vite` | `bliSolid()`, the Vite plugin | Node (`vite.config.ts`, `vitest.config.ts`) |

Two optional peers: `@tanstack/virtual-core` (`^3.13`) for `./virtual`, and
`@testing-library/dom` (`^10`) for `./mock`. Only an app that imports the
subpath installs it; the templates carry both.

**Node 22.12 or newer.** Solid's compiler, `@solidjs/compiler` (a native
binding, pinned exactly at `2.0.3`, a dev dependency of the app), and its
Vite tooling need it. The templates say so in `engines`.

**The compiler is `bliSolid()`**, from `@khimo/bli-app/vite`, in
both `vite.config.ts` and `vitest.config.ts`:

- it compiles every `.tsx`/`.jsx` outside `node_modules` with
  `@solidjs/compiler` and leaves the TypeScript to esbuild (`jsx:
  'preserve'`);
- it resolves the `browser` condition always, and `development` while
  serving, so Solid's development diagnostics print in the dev server and
  never ship;
- it dedupes `solid-js` and `@solidjs/web`: one Solid per app.

It is Vite 5's plugin (the templates pin `vite` 5.4 and `vitest` 2.1). There
is **no hot reload**: a change reloads the page. The SDK itself ships
compiled, so `bliSolid()` skipping `node_modules` is right. The test
config adds `resolve.conditions: ['development', 'browser']` and
`test.server.deps.inline` for `solid-js`, `@solidjs/` and `@khimo/`, so Vite
resolves one Solid with those conditions for the SDK's dist too (the
`bli-app:testing` skill).

**They are not on any public registry.** This plugin carries the SDK
packages as npm tarballs in its `vendor/` directory, and a panel keeps its
own copy in `<panel>/vendor/`, installed through `file:` specs:

```json
"dependencies": {
  "solid-js": "2.0.4",
  "@solidjs/web": "2.0.4",
  "@tanstack/virtual-core": "3.19.14",
  "@khimo/bli-app":  "file:vendor/khimo-bli-app-0.1.0.tgz",
  "@khimo/bli-app-engine": "file:vendor/khimo-bli-app-engine-1.1.0.tgz",
  "@khimo/bli-app-core":   "file:vendor/khimo-bli-app-core-2.5.0.tgz"
},
"devDependencies": {
  "@khimo/bli-app-bundle": "file:vendor/khimo-bli-app-bundle-0.6.0.tgz",
  "@solidjs/compiler": "2.0.3",
  "@testing-library/dom": "10.4.1"
},
"overrides": {
  "@khimo/bli-app-core": "$@khimo/bli-app-core",
  "@khimo/bli-app-engine": "$@khimo/bli-app-engine"
}
```

Never write the `@khimo` entries by hand: `scripts/vendor-sdk.mjs <panel-dir>`
does it, for `/bli-app:new` and `/bli-app:update` alike.

- **Commit `vendor/`.** It is what makes `npm install` work on a machine with
  no registry access and no plugin.
- **The overrides are not optional.** `@khimo/bli-app` asks for
  `@khimo/bli-app-core@^2` and `@khimo/bli-app-engine@^1`, and the
  `@fna` scope on the public npm registry belongs to someone else. Without the
  overrides, anything that resolves those ranges from a registry installs a
  stranger's package.
- **All of them move together**, and Solid with them. Updating one alone
  gives a core and an SDK that disagree about `Api`, or two engines with two
  HIP sessions; a `solid-js` other than the SDK's exact peer gives two
  Solids, and a context one provides is not found by the other.
- Check: every `@khimo/` entry in `package-lock.json` has a `resolved` that
  starts with `file:`, and `npm ls solid-js @solidjs/web` lists one version
  of each.

FIXME: the vendoring script pins the `@khimo` packages only; moving `solid-js`
and `@solidjs/web` to the SDK's exact peer version is the
`bli-app:update` command's step, not yet the script's.

---

## Two rules that only fail on somebody else's machine

- **A package that imports `@khimo/x` at runtime must declare it.** Workspaces
  resolve a sibling whether or not it is declared, so a missing dependency is
  invisible in the monorepo and fails on a consumer's first import. The dep
  guard reads `dist/`, because that is what ships — a type-only import
  disappears at build time, a value import does not.
- **Build before test.** `@khimo/bli-app` imports
  `@khimo/bli-app-core` and `@khimo/bli-app-engine` by package
  name, whose entries are their `dist/`, so on a clean tree the test run
  cannot resolve them. Do **not** fix that with a repo-wide alias to the
  sources: it would redirect the packaging guard away from `dist` and disarm
  the check that catches an export map which cannot import itself.

That packaging guard exists because of a real bug: a `.tsx` module imported as
`./x.jsx` type-checks and emits verbatim, so the built package could not import
itself while every test passed. **Import the built `dist` when you change
anything about exports.**

---

## Shipping a panel

`blapp.config.json` sits beside `package.json`:

```json
{
  "id": "my-panel",
  "name": "My Panel",
  "version": "0.1.0",
  "description": "…",
  "author": "…",
  "homepage": "…",
  "help": "HELP.md",
  "inputs": ["pointer"],
  "pwa": { "short_name": "Panel", "theme_color": "#191817", "background_color": "#191817", "lang": "en" },
  "root": "dist",
  "out": "dist-blapp/my-panel-0.1.0.blapp"
}
```

```bash
npm run build && npx bli-app-bundle
```

`CHANGELOG.md`, the help and the developer's `README.md` (read for the app's
rules) are looked for **beside the config passed with `--config`**, not in
the project root: a project that writes its configs elsewhere puts them
there too. A refusal names the config's path ("beside
`<path>/blapp.config.json`").

### The gateway's limits

Refused by the bundler before anything is written, so the failure is in the
build and not at upload:

| limit | value | what to do |
|---|---|---|
| `description` | **200 bytes** of UTF-8 (measured on a gateway: a longer one is refused at upload). The gateway counts bytes, so `é` is two and `日` three | summarise, and point at the help |
| the app, unpacked | **20 MB** (the gateway counts the archive's declared sizes and the unpacked tree) | the refusal lists the largest files. Large images are usually what does it: **lossless WebP** (`cwebp -lossless -exact`) keeps every pixel of a PNG and is about 30 % smaller; Chrome 68 and Safari 14+ decode it |
| entries | 500 | |
| `name` / `author` | 128 bytes | |
| `homepage`, and the `icon`, `help` and `changelog` paths | 255 bytes | |

### The gateway's cache: every file but `index.html` carries its content in its name

The gateway serves `/apps/<id>/` with `Cache-Control: max-age=315360000` —
**ten years** — and revalidates only `index.html`. Any other file is taken
from the device's cache for as long as its URL stays the same, so a file
whose name does not change when its content does is an update nobody sees:
measured on a TV, an updated app kept playing the cached copy of a video
clip the update had replaced, while a fresh request got the new one. It is invisible in
development and on a first install, and shows up only on a device that
loaded an earlier version — as a fix that "did not work".

**Only `index.html`, `blapp.json` and `CHANGELOG.md` ship under a fixed
name.** `index.html` is revalidated; `blapp.json` is never served;
`CHANGELOG.md` is there for one reader, the admin page of gateways older
than `blapp.json`'s `changelog`, which reads it by that name — the app
reads the hashed copy (below). Every other file must carry its content in its name,
and the bundler **refuses one that does not**, naming each. What the bundler
writes, it names that way itself:

- the web app manifest (`manifest.<hash>.webmanifest`);
- the install icons it references, moved from `icons/icon-192.png` to
  `icons/icon-192.<hash>.png` and so on (an icon the author's own manifest
  or `<link>` references keeps its name, and is then refused like any other);
- the `icon`, the `help` and the `changelog` of `blapp.json` (below).

A file it renames is shipped under the new name only, so **nothing may still
point at the old one**: the bundler refuses a build where an `<img>`, a CSS
`url()`, a script or the app's own manifest names a renamed install icon
(`/apps/<id>/icons/icon-192.png`) or a declared `icon` it moved, naming the
file and where it is referenced. Reach an icon through what names it — the
`<link rel="icon">` the bundler writes, `apps[]` — or import your own copy
from `src/`.

A `?v=` stamp on a fixed name is not enough: the gateway lets an author
install the same version again with different files, and the same version
is the same `?v=`. A name carrying a content hash changes whenever the bytes
do.

What Vite builds from `src/` is already hashed (`index-<hash>.js`,
`keepawake-<hash>.mp4`). The bundler tells a hash from a name by its shape,
so a name that only looks like one is refused like any fixed name: a word
and a number (`photo-Sunset12.jpg`) or a resolution (`clip-1920x1080.mp4`). What it copies from **`public/`** is not: keep
`public/` to the install icons, and **import every other file from `src/`**
(`import clip from './assets/clip.mp4?url'`), so the build names it by its
content. A source map (`index-<hash>.js.map`) counts as hashed.

Two traps on the way:

- **Vite inlines an asset under 4 KB as a `data:` URI**, and `media-src`
  refuses `data:`, so a small imported clip or sound would never play. The
  templates' `vite.config.ts` keeps audio and video out of inlining
  (`build.assetsInlineLimit` as a function that returns `false` for them).
- **A URL built from `import.meta.env.BASE_URL`** (`${BASE_URL}clip.mp4`) is a
  fixed URL: import the file instead. The changelog and the help are found
  through `apps[]` or the metas the bundler writes into `index.html`
  (below), never by a name written in the app.

### The icon, the help and the changelog, always in `blapp.json`

Every `blapp.json` the bundler writes carries all three — the `changelog`
as described under "What changed" below:

- **`icon`** — what the gateway's admin page draws beside the app (a 32 px
  square, scaled to fit). By default the 192 px install icon (a PNG every
  browser draws, sharp on any screen at 32 px), as
  `icons/icon-192.<hash>.png`. Declare `"icon"` in `blapp.config.json` for
  another image inside the build: it must be there, and the bundler moves it
  to a name carrying its content (`logo.png` → `logo.<hash>.png`; one Vite
  already hashed is kept as it is). An app exempt from installing (below)
  ships no install icons, so it must declare one.
- **`help`** — the app's help, a Markdown file for **the person who installs
  and uses the app**, never the developer. Declared in `blapp.config.json`
  as the source file beside it (`"help": "HELP.md"`): it must be there, end
  in `.md`, and never be a `README.md`, the developer's file the bundler
  reads for the app's rules. The bundler **refuses to build without it**,
  ships it at the bundle root as `help.<hash>.md`, and writes that name as
  `help` in `blapp.json`. No `README.md` ships at all: one in the build
  output is a fixed name, and refused. `/bli-app:update` seeds
  `HELP.md` from the template for an app that has none, and declares it.

All three paths follow the gateway's rules, checked by the bundler before
upload: relative, inside the bundle, no `..`, no `:` (that would be a web
address), at most 255 bytes. The gateway does not check that the
files exist; the bundler does.

The gateway publishes them in `/blgwpservices.json` `apps[]` as absolute
addresses ending in `?v=<version>` (`icon`, `help` and `changelog`, empty
strings when an app has none), and its admin page shows the icon and links
the help and the changelog. Read them from there, or from the
`bli-help`/`bli-changelog` metas in `index.html`, never by a fixed name: the
names change with every new icon, help or changelog text. A gateway older
than that release ignores `help` and `changelog` (it ignores any key it does
not read) and publishes the icon without `?v=`, which the hashed name makes
harmless.
FIXME: name the gateway version once it ships.

**What the help says**, in this order (the templates' `HELP.md`):

1. **What it is** — a paragraph: what the screen shows, what a person can do
   with it (or that it has no buttons and sends nothing), and where it runs:
   a TV with its remote, a computer, a tablet, a phone.
2. **Which bundle** — when there are several: a table of file, the devices
   each suits, its size, and what a device that cannot hold one shows.
3. **Install it** — admin panel, **Interfaces → Custom apps → +**, and the
   URL it ends up at.
4. **Create the resources** — the area, then a table with one row per
   resource: zone, name, type, what it is in the app. That names must match
   (case does not), what a missing one looks like, and the traps found on a
   real gateway (for example: every Dummy-driver resource needs its own
   address, or they share one state).
5. **Sign in and sign out** — including any gesture, and where it does not
   work (LG's newer remotes have no number keys).
6. **What it follows** — one line per kind of resource: which states it
   reads and the rule, in plain words.
7. **On a TV** — the screen saver, what shows after an update, how to close
   it.

No build, code or repository notes: those stay in `README.md`. The
`description` (200 bytes) can only summarise; end it by pointing at the
help.

### What changed: `CHANGELOG.md`, in every bundle

`CHANGELOG.md` sits beside `blapp.config.json`, and **the bundler refuses to
build a version it has no entry for**. An entry is a `##` heading naming the
version — `## 1.2.0`, `## [1.2.0] - 2026-11-10` or `## v1.2.0 — 2026-11-10` —
with text under it; the version must stand alone (`## 1.2.01` is not 1.2.0)
and an empty entry does not count. Newest first, written for the people who
use the app, not for its developer. A list item (`-` or `1.`) may wrap onto
indented lines: it is still one item, in the app and in the bundler's
reading. `###` subheadings are shown as lines of their own. A heading is
`#` and a space at the start of a line, so a wrapped line that starts with
`#123` stays text. Every entry the bundler accepts is shown:

```markdown
# Changelog

## 1.2.0 — 2026-11-10

- The cover shows on every queue row.
- Products that follow another are hidden behind it.

## 1.1.0

- First release on the TV.
```

It ships at the bundle root as `changelog.<hash>.md`, a name carrying its
content, and that name is the `changelog` written to `blapp.json`. the admin page of gateways older than the `changelog` key reads
`/apps/<id>/CHANGELOG.md` by that name (stamped with the version), so the
same text also ships as `CHANGELOG.md`, for that page only: the app never
reads it, because a device keeps the first copy of a fixed name. A `CHANGELOG.md` the build left in `dist/` is replaced, with a
warning.
`"changelog"` is not a config choice: leave it out of `blapp.config.json`.
Gateways that read the key publish it in the app's `apps[]` entry, as an
absolute URL with `?v=<version>`. Older gateways ignore it, so the bundler
also writes both names into the bundled `index.html`, which every gateway
revalidates:

```html
<meta name="bli-changelog" content="changelog.<hash>.md">
<meta name="bli-help" content="help.<hash>.md">
```

Both are relative to `index.html` (resolve them against `document.baseURI`).
People can see what changed in two places:

- **In the app.** Both templates find the changelog through `createWhatsNew` in
  `src/whatsNew.ts`: the `changelog` of the app's own `apps[]` entry, else
  the `bli-changelog` meta, else — in development only, where the Vite dev
  server serves the project's own file — `./CHANGELOG.md?v=<version>`. With
  none of these (an app bundled before the bundler named it) there is no
  What's new. A browser that remembers no version shows nothing and
  remembers the running one, however many entries the changelog has: a
  fresh install (a new browser, a new TV profile, cleared storage) and an
  update from a version made before What's new look the same, and it never
  guesses — so that update does not open What's new by itself, and its
  control is always there. After an update from a remembered version the
  app opens "What's new" by itself with every entry since, once: the
  version is remembered as it opens, so leaving without closing it does not
  show it again. Closing it gives focus back to what opened it. A "What's new" control (the app
  bar on a panel, beside the title on a TV) opens the whole changelog any
  time. The text is drawn as text, never as HTML. The running version comes
  from `blapp.config.json` at build time (`import.meta.env.APP_VERSION`, set
  in `vite.config.ts`), so the two cannot disagree.
- **In the gateway's admin page** (Interfaces → Custom apps), linked beside
  the help, from the gateway release that reads `changelog`. FIXME: name
  that gateway version once it ships.

So a release is: bump `version` in `blapp.config.json` **and** `out`, add the
entry, bring `HELP.md` up to date with what changed for the people who
install and use it, then `npm run bundle`.

### Installing: every app is an installable app

Every app installs on a computer or a phone as an app of its own, and
`bli-app-bundle` (0.3.0 on) **refuses** a `.blapp` that would not — an
error, not a warning:

- **It writes** `manifest.<hash>.webmanifest` from the config (`name`,
  `description`, and `pwa`: `short_name` default `name`, `theme_color`
  default `#000000`, `background_color` default `#ffffff`, `lang` default
  `en`, `display` default `standalone`), with `start_url` and `scope` `./`
  and `id` **`/apps/<id>/`** — a relative id resolves against the *origin* of
  `start_url` (MDN, manifest `id`), so `"./"` would give every app on a
  gateway the same identity. And into `index.html`, unless already there:
  `<link rel="manifest">`, `<meta name="theme-color">`,
  `<link rel="apple-touch-icon">`, `mobile-web-app-capable`,
  `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`. An
  `index.html` that links its own manifest has that one checked instead.
- **It requires** PNGs at exactly these sizes, read from the PNG header:
  `icons/icon-192.png` (192), `icons/icon-512.png` (512),
  `icons/icon-maskable-512.png` (512, maskable), `icons/apple-touch-icon.png`
  (180). The templates render them from `icon.svg` with `npm run icons`
  (`scripts/icons.mjs`, Playwright's Chromium — already there for
  `/bli-app:verify` — so the bundler carries no image library), into
  `public/icons/`, committed. `test/icons.test.ts` fails when they are stale.
- **Content-hashed URLs.** `/apps/` is cached for ten years at an unchanging
  URL (above, "The gateway's cache"); only `index.html` is revalidated.
  The manifest's name and every icon the bundler references carry a content
  hash in the file name (`icons/icon-192.<hash>.png`), so an update reaches
  devices that had seen the old one. The files in `public/icons/` keep their
  plain names in the source; only the bundle renames them.
- **No service worker.** Chrome dropped the fetch-handler requirement for
  installing from the menu in 108 (Android) and 112 (desktop) —
  [Revisiting Chrome's installability criteria](https://developer.chrome.com/blog/update-install-criteria);
  MDN lists none ([Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)).
  Only Chrome's *automatic* install prompt still wants a fetch handler, and
  Chrome ignores one that does nothing; a worker that did something would
  sit between the app and HIP, `/blgwpservices.json`, `/a/`, `/hls/`,
  `/blob/` and the session — the requests whose credentials this SDK guards
  (the 401 rule). Installing is from the browser's menu — the source above
guarantees that path only; the automatic prompt may never appear.
- **The CSP already allows it**: `manifest-src` and `img-src` name the app's
  own directory (the gateway's per-app Content-Security-Policy); `/apps/` is
  static, served with no
  authentication, so the browser's cookie-less manifest fetch gets it.

**What a browser needs** ([web.dev: install criteria](https://web.dev/articles/install-criteria),
MDN above): `name` or `short_name`, `start_url`, a 192 and a 512 px icon,
`display` standalone / fullscreen / minimal-ui / window-controls-overlay, no
`prefer_related_applications` — and a **secure context: HTTPS, or
`localhost` / `127.0.0.1`**. A gateway at `http://<address>` is not one, so
Chrome, Edge and Android offer no install there. The gateway serves HTTPS on
port 443 only once its device certificate (`/mnt/device_config/bundle.pem`,
`lighttpd-cond-ssl`) is provisioned; whether browsers trust that certificate,
and so offer to install over it, has not been established — never promise
it. iOS: Share → *Add to Home Screen*; from iOS 26 every site added opens in a
window of its own, like an installed app ([WebKit, Safari 26](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/));
WebKit says nothing about HTTPS, so neither do we.

**Checked**: `/bli-app:verify` serves the build as the bundle ships it (the app's
own bundler writes the manifest in) and asks the full Chromium over
DevTools — `Page.getAppManifest`, `Page.getInstallabilityErrors` — failing on
any error it lists, on a manifest it did not read (Playwright's headless
shell reports none for a page with no manifest at all, so the check insists
on the manifest it read), and on a CSP violation or a failed load of the
manifest or an icon. It passes on `127.0.0.1` because loopback is a secure
context, and says so. `/bli-app:audit` flags missing or wrong-sized icons and a
colour that is not one, before any build.

**The one exception** is the developer's written request, quoted and dated,
in the README:

```markdown
## App rules on top of the design defaults

- **the app** · `installable` · not installable: it only ever runs on the kiosk
  > "it is a kiosk, nobody installs it" — owner, 2026-11-09
```

With it the bundler requires and writes nothing and prints that it honoured
it; `/bli-app:verify` skips the check with the same note. An agent writes the
entry only when the developer wrote that request — never on its own judgement.

**`inputs`** (optional) says how the app is operated: a list of
`touch`, `pointer`, `remote`. Absent, empty or holding no known value means
`["pointer"]` (an app that says nothing is assumed to need a mouse). Unknown
values and repeats are ignored with a warning, so newer values do not break
older gateways.
`remote` is a promise that the app is fully operable with the arrow keys, OK
and Back alone, and that it runs on LG webOS 5 (Chrome 68). The build enforces
the second half: with `remote` declared, every `.js` file must use no syntax
newer than Chrome 68 (no `?.`, `??`, class fields, `#private`, logical
assignment, numeric separators, top-level `await`, `export * as ns`, regex `d`
flag), or it fails naming file and line:column. Set Vite's
`build.target` to `chrome68`. The gate reads syntax only: esbuild with target chrome68 rewrites a `/x/d` literal into `new RegExp("x", "d")`, which the gate cannot see and Chrome 68 throws on, and runtime APIs (`globalThis`, `Array.prototype.flat`) are not checked. The SDK's polyfills (`@khimo/bli-app/polyfills`, imported first by `src/entry.ts`) add what Solid's runtime needs beyond Chrome 68 (`queueMicrotask`, `globalThis`, `Array.prototype.flat`, `Promise.allSettled`); `src/tv/legacy.ts` in the TV template is for what the app itself uses beyond them, and the `bli-app:tv` skill says how to check a build. The gateway publishes each app's `inputs` in
`apps[]`, read with `useBli().index.apps`.

`scopes` and `entry` are ignored: the gateway no longer reads them, the build
warns and does not write them. The app always opens at `index.html` in the
bundle root, which must exist.

**`id` must equal the `base` in `vite.config.ts`** (`/apps/<id>/`). An
installed app is served from that path; a mismatch gives a page whose assets
404 and whose console says nothing useful.

Add `dist/`, `dist-blapp/` and `*.blapp` to `.gitignore`.

---

## Monorepo wiring

If the panel lives in a workspace repo alongside the SDK sources:

- add it to the root `package.json` `workspaces` (a glob of the
  apps' directory is fine — but then make sure any workspace-name guard derives
  its list from that field rather than a hardcoded set of directories);
- **use the SDK's built `dist`, by package name**, as an installed app does:
  build the SDK first (`npm run build` at the root), then run the panel. The
  Solid package's `dist` is already compiled by Solid's compiler, and
  `bliSolid()` compiles only the app's own `.tsx`, so nothing about the SDK
  needs an alias;
- give it a `vitest.config.ts` with `bliSolid()`, the conditions and the
  inlined dependencies of the template's, so its tests resolve the same SDK
  and the same Solid the dev server does;
- **list that config in the root's vitest workspace (its `projects`).** A project that is not
  listed is a project whose tests nothing runs, and it will sit green and
  unexecuted for months;
- **one Solid**: the workspace root installs `solid-js` and `@solidjs/web`
  once, at the SDK's exact peer version, and the panel has no
  `node_modules` of its own. `bliSolid()` dedupes them within a build; two
  installed copies are still two Solids, and a context provided by one is
  not found by the other (`ContextNotFoundError` from `useBli()`).
