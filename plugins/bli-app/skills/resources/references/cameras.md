# Cameras

Sourced from the SDK's camera documentation and its `Camera` façade.
Everything below is in one of those two; nothing
here is inferred.

---

## 1. Finding them

**Cameras are frequently in the `global` zone, not in a room.** If a panel
looks like it has no cameras, that is the first thing to check.

```ts
index.byType('CAMERA')          // the reliable way
index.globalZone()              // …and why walking only the room zones misses them
const camera = createCamera(address);
```

---

## 2. Three ways to show a picture, and when each is right

The façade builds the URL; the app chooses the element.

```ts
camera.snapshotUrl()                  // /a/webview/<path>/snapshot
camera.snapshotUrl(Date.now())        // …?t=… — a still, refreshed on demand
camera.mjpegUrl()                     // /a/webview/<path>/mjpeg
camera.hlsUrl()                       // /hls/<path>/index.m3u8
camera.hlsUrl({ substream: true })    // /hls/<path>/SUBSTREAM/index.m3u8
```

| | use it for |
|---|---|
| **snapshot** | tiles and grids. Cheapest by far — poll it with a cache-buster instead of holding a stream open per tile |
| **mjpeg** | a live view without a media player. **One long-lived connection per camera**; browsers cap concurrent connections per host, so a wall of them starves everything else the panel does, HIP included |
| **hls** | a real player, or full screen. `substream: true` when bandwidth matters |

**The pattern that works:** `snapshotUrl(tick)` on the wall, and upgrade to
`mjpeg` or `hls` only for the camera the user actually opened.

```tsx
const [tick, setTick] = createSignal(0);
onSettled(() => {
  const id = window.setInterval(() => setTick((t) => t + 1), 5000);
  return () => window.clearInterval(id);       // the cleanup, when the owner ends
});

<img src={camera.snapshotUrl(tick())} alt="" onError={() => setFailed(true)} />
```

The TV template's `createTick(ms)` is this, paused while the page is hidden
(`/bli-app:audit`'s `timer-while-hidden`): use it rather than a bare
interval.

Without the cache-buster the picture never updates — the browser serves the
first frame forever.

**Always handle `onError`.** A camera that is offline, still booting, or simply
unreachable returns nothing, and an `<img>` with no fallback renders an empty
box. Draw a deliberate "No picture" state.

### Resolutions

There are exactly two variants, and only one switch:

- **full stream** — `hlsUrl()`
- **substream** — `hlsUrl({ substream: true })`, the low-resolution/low-bandwidth
  variant, appended as `/SUBSTREAM` in the path.

Whether a camera has one at all is published:

```ts
camera.supportsSubstream    // resource.raw.rtspSubstreamSupport
camera.supportsRtsp         // resource.raw.rtspSupport
```

There is **no** arbitrary resolution parameter, and snapshot/MJPEG have no
variants. Do not build a resolution picker the gateway cannot answer.

### Playing HLS

Safari and iOS play HLS natively. **Chrome and Firefox need `hls.js`**, which
assigns a `blob:` URL to the `<video>` and builds its demuxer worker from an
inline blob — which is why the CSP allows `blob:` for **both** `media-src` and
`worker-src`. Without `worker-src` it silently demuxes on the main thread and
merely stutters, so a panel that "works but is janky" is worth checking there.

### Live view: MJPEG first, HLS when it streams

Both templates ship **`src/media/LiveCamera.tsx`**, the live view done once
and verified in browsers. Use it for the camera the user opened; keep
snapshots for the wall.

```tsx
import { LiveCamera, type LiveMode } from './media/LiveCamera.jsx';

// keyed: another camera mounts a fresh view (Solid has no `key`)
<Show when={name()} keyed>{() =>
  <LiveCamera camera={createCamera(address)} class="viewer__picture"
              onMode={(mode: LiveMode) => …} />}       // 'mjpeg' | 'hls' | 'stills'
</Show>
```

What it does, in order:

1. **MJPEG at once.** An `<img>` on `mjpegUrl()` is the fastest first picture.
2. **HLS underneath, if the camera streams RTSP** (`supportsRtsp`): a muted,
   inline `<video>` starts on `hlsUrl()` *under* the picture — natively where
   `canPlayType('application/vnd.apple.mpegurl')` says so (Safari, iOS, LG
   webOS), else through **hls.js**, imported only then (`import('hls.js/light')`),
   so an app that never opens a live view never downloads it. hls.js is pinned
   (`"hls.js": "1.7.4"`) because the build is checked against Chrome 68.
3. **Hand over at the first frame actually presented** —
   `requestVideoFrameCallback`, or the first `timeupdate` past 0 where there
   is none (Chrome 68) — never at `canplay` or `loadeddata`, which fire
   before anything is on screen. The picture fades out over the video and the
   MJPEG is **closed** (its `src` becomes a blank `data:` GIF; removing the
   element alone may not abort the response), which gives the connection
   back to HIP.
4. **Fallbacks.** HLS that errors, or shows no frame within a guard
   (`HLS_START_GUARD_MS`, 15 s — a guard against a playlist that never gets
   a segment, not a synchronisation), is dropped and the MJPEG stays. After
   the handover the MJPEG is closed, so a stream that dies must bring it
   back: an error, `ended`, or a stall (`waiting`/`stalled`) with no
   progress within `HLS_STALL_GUARD_MS` (10 s) all do — and it comes back
   the way it left: the picture over the video, which keeps its last frame
   until the picture has one (its `load`, or `HANDBACK_GUARD_MS`, 3 s), so
   there is no black gap — for every way out of HLS: a failure, a refused
   session, and another stream asked for (`substream` changing), which
   then starts at once under the picture. An MJPEG that fails becomes
   polled snapshots.
5. **A failed HLS is tried again** — after `HLS_RETRY_MS` (5 s, 15 s,
   60 s, then every 60 s while mounted), the old player destroyed first, one
   player and one MJPEG at a time; a stream that plays again starts the
   backoff over. The gateway makes this necessary: its mediamtx (0.23.x,
   `hlsVariant: lowLatency` by default) closes a camera's HLS muxer when the
   camera reconnects, its path or source closes, a writer fails or the
   configuration is reloaded, and then answers the playlist — including a blocked `_HLS_msn` request, woken —
   with **500**; the next request makes a new muxer, numbered from the start
   again, so hls.js's next `_HLS_msn` is beyond it and gets a **400**, which
   hls.js never retries (mediamtx 1.21.1+ answers 404 instead of 500). hls.js
   sends `_HLS_msn` / `_HLS_part` / `_HLS_skip` whenever the playlist
   advertises `CAN-BLOCK-RELOAD` and `CAN-SKIP-UNTIL`, whatever its
   `lowLatencyMode` (1.7.4 `base-playlist-controller.ts`). Seen in the
   field: tv-cameras 0.2.6 in Firefox, a 500 on
   `stream.m3u8?_HLS_msn=8&_HLS_part=6&_HLS_skip=YES`, and the MJPEG for
   good. hls.js failing to load or start is retried too, and so is a 401
   while the gateway session is alive (item 6). Not retried: a refused or
   ended session (403, a 401 with the gateway session gone, signed out), a
   browser that cannot play HLS. The MJPEG is closed when the fade ends or is
   cancelled, at once when no fade will run (reduced motion, no duration,
   not rendered), and by a guard just after the fade's own length when the
   browser never says (a background tab runs no transitions).
6. **Never a `/hls/` request without a session.** `/hls/` is mediamtx
   behind the gateway, authenticating each request by the `session` cookie.
   With the cookie, a refused request is a bare 401; **without any session
   cookie it is a 401 with `WWW-Authenticate: Basic`**, which opens the
   browser's own credential dialog. HLS cannot omit the cookie — it is the
   credential — so LiveCamera never asks without one: it starts HLS only
   while the readable `whoami` cookie (set and emptied with `session`) says
   signed in, hls.js checks it again before every request (`xhrSetup`
   throws, so nothing is sent), and a 403 drops HLS at once. **A 401 is a
   refusal only when the gateway session is gone**: LiveCamera asks the
   gateway (`sessionAlive`, by default the SDK's own session probe — a
   WebSocket handshake on `/ws/hip`, which never meets a `Basic` challenge),
   and while waiting for the answer ignores the player's other errors. Gone:
   HLS ends, as for a 403 — only on that positive answer. A probe that
   cannot say (it failed, the gateway does not answer HTTP either, or no
   answer within `SESSION_PROBE_GUARD_MS`) is a network blip, not a
   sign-out: HLS is retried on the usual backoff, and a 401 after that asks
   again. Alive: the 401 was mediamtx forgetting an HLS
   session (1.21 and later, below), so the view hands back to the MJPEG,
   covered, and retries HLS on the usual backoff from `index.m3u8`, which
   opens a new session. Under the gateway's mediamtx 0.23 a 401 with the
   cookie means the cookie was refused, the probe says so, and HLS ends as
   it always did. A native
   player fetches its own playlist refreshes, which cannot be checked one by
   one; signing out unmounts the view, so only a sign-out from another tab
   of the same browser, mid-stream, is uncovered — an open `FIXME:` in
   `LiveCamera.tsx` (a cross-tab signal, or mediamtx dropping the Basic
   challenge, would close it). This is how the gateway's mediamtx 0.23
   authenticates `/hls/`.

The mode is on the element too (`data-live-mode`), so a browser check can see
which one is on screen. Mount it under a keyed `<Show>` per camera: another
camera is a fresh start. The box isolates its layers (`isolation: isolate`),
so the picture never paints over a button beside it.

On a TV the full-screen video is a playing video: it holds off webOS's
screen saver and the keep-awake clip lets go; a LiveCamera in a tile does not
count.

To watch the handover in `npm run dev`, give bli-mockup a stream — H.264
baseline in MPEG-TS plays everywhere that plays HLS:

```bash
ffmpeg -f lavfi -i testsrc2=size=640x360:rate=25 -t 120 -c:v libx264 \
  -profile:v baseline -pix_fmt yuv420p -g 50 -f hls -hls_time 2 \
  -hls_list_size 0 /tmp/hls/index.m3u8
BLI_MOCKUP_HLS=/tmp/hls npm run dev
```

bli-mockup serves it as the gateway's mediamtx serves a camera (0.23,
low-latency variant): `index.m3u8` names `stream.m3u8`, a live window over
the directory played round and round, which advertises
`CAN-BLOCK-RELOAD=YES` and `CAN-SKIP-UNTIL`, blocks a `_HLS_msn` reload
until that segment exists, answers 400 to one beyond the next segment, and
sends delta updates for `_HLS_skip`. `POST /__bli-mockup/hls-close` with
`{ "seconds": 8 }` (or `closeHls(8)`) closes it the way a reconnecting camera
does — 500 to everything, then a new muxer from 0 — to watch the retry.

`mediamtx: '1.21'` (`BLI_MOCKUP_MEDIAMTX=1.21` in the template's
`vite.config.ts`, or `POST /__bli-mockup/hls-mediamtx` with
`{ "version": "1.21" }`) serves it as mediamtx 1.21.1 and later do instead.
They add HLS sessions: `index.m3u8` answers a 302 to `?cookieCheck=1`, then
makes a session that every URI it lists carries as `?session=<uuid>`, and a
playlist or segment without a session it knows is **401** "session not
found". A closed muxer answers **404**, not 500; its
sessions stay 404 for up to 30 s after the close, then are forgotten (401),
as is a session unused for 30 s — a background tab whose timers are
throttled past 30 s meets it. A view recovers by asking `index.m3u8` again,
for a new session: LiveCamera does, after checking the gateway session is
alive (item 6). `POST /__bli-mockup/hls-forget-sessions` (or
`forgetHlsSessions()`) makes the mockup forget every session at once, the
same 401 without the wait.

**Proved in browsers** against the built app, served under the per-app CSP by
bli-mockup (`BLI_MOCKUP_HLS=<dir>` serves an ffmpeg-made stream; its MJPEG is
a held-open `multipart/x-mixed-replace` and logs when it is closed): native
HLS and hls.js both hand over and close the MJPEG in Google Chrome with no
CSP violation; with no stream it stays on MJPEG; with the MJPEG refused it
shows snapshots; a stream that ends goes back to MJPEG; a sign-out
mid-stream sends no further `/hls/` request; with the mockup's muxer closed
for 8 s, the view goes back to MJPEG and hands over again — through hls.js
back in 4.9 s and HLS again 15 s after the close (hls.js's two playlist
retries, then LiveCamera's 5 s retry and the new muxer's first two
segments), through Chromium's own HLS player back in 15.6 s (it stalls
rather than errs, so the 10 s stall guard decides) and HLS again 21.7 s
after. On Chrome 68 (open-source
Chromium, no H.264) hls.js loads without an error, cannot play, and the
MJPEG stays. jsdom-tested only: a real LG TV's native HLS handing over, the
stall guard, and the fade's cancel and guard paths.

---

## 3. Why the façade builds the URL and you do not

The path shape, the two view names and the encoding are **gateway knowledge**,
not app choices. Every segment is `encodeURIComponent`-ed, because camera and
zone names contain spaces and ampersands (`HIKVISION%20DS-2DE4225W-DE`,
`Sala de estar`), and getting the encoding wrong yields a 404 that looks like a
broken camera.

Verified against an installation with ten cameras: **`snapshot` and `mjpeg` are
the only view names** — everything else 404s.

---

## 4. PTZ

```ts
camera.panLeft()  / panRight() / panStop()
camera.tiltUp()   / tiltDown() / tiltStop()
camera.zoomIn()   / zoomOut()  / zoomStop()
camera.home()
camera.preset(n)                     // PRESET { NUM: n }
```

The wire names are **space-separated**: `PAN LEFT`, `TILT UP`, `ZOOM STOP` —
the SRT convention outside the RENDERER family.

**These are momentary.** `panLeft()` starts moving; `panStop()` stops it. Wire
them to **press and release**, not to click, and make touch and mouse behave
identically — otherwise the camera keeps moving after the finger lifts. (Which
is another reason for pointer events with capture; see `bli-app:ui`.)

**A start is always followed by its stop.** Start on `pointerdown` with pointer
capture; stop on `pointerup`, `pointercancel` and `lostpointercapture` — once
per hold, since the last two both arrive — and also on window `blur`, when the
page turns hidden, and when the control goes away. Send the stop at once, not
after the start is acknowledged, and keep it out of anything that could drop or
supersede it (an optimistic overlay, a throttle, a debounce): send these with
`camera.command('PAN STOP', {}, { optimistic: false })`. A stop sent to a
camera that is not moving does no harm; a stop never sent leaves it turning.

With a TV remote the arrows are the natural pad, but they also move focus. Make
it a mode: a press on the PTZ control puts focus on a pad element that takes the
arrows (keydown starts, keyup stops, `event.repeat` ignored), and Back leaves
the mode without closing the view. Whether a real TV always delivers the keyup
of a held key is unverified; stop on the pad losing focus as well.

### Whether to offer PTZ at all

Two signals, and you want both:

```ts
const hasPtz = camera.configuration['supportsPTZ'] === true
  || camera.commands.some(isPtzCommand);
```

`supportsPTZ` is what the gateway publishes for ONVIF cameras, so it decides.
But a driver that declares `PAN LEFT` and friends *without* setting the flag
still has real capability, and burying it would be wrong.

**Many real cameras declare `supportsPTZ: false` and no commands at all** —
those get a picture and nothing else, which is correct.

The flag alone means every axis; declared commands mean the axes declared (a
pan needs both `PAN LEFT` and `PAN RIGHT`). Offer presets only when `PRESET` is
declared. **Nothing publishes how many presets a camera has**: the SDK's
built-in range for `NUM` (0–30) is the standard's, not the camera's. Use a
published range when the document carries `specs`; otherwise draw a short,
honest row and say in the code that the count is not known.

### Where to put it

PTZ belongs where the picture is big enough to aim by — a full-screen or
overlay view, not a 300px tile. Aiming a camera is an eyes-on activity.

Draw it as a d-pad with icons. A row of buttons labelled `PAN_LEFT`,
`PAN_RIGHT`, `TILT_UP` is the single clearest sign of a panel showing you the
wire instead of a product.

---

## 5. The CSP, which decides whether any of this works

An installed app may load camera media from **exactly two places**:

| | |
|---|---|
| `/a/webview/` | snapshot and MJPEG — in `img-src` |
| `/hls/` | HLS — in `media-src` and `connect-src` |

The façade only ever builds URLs inside them. **Constructing a camera URL by
hand against another host — the camera's own IP, an RTSP gateway, anything —
works in dev and is blocked by the browser once installed.**

`supportsRtsp` tells you the camera *has* an RTSP stream. It does not mean the
page may fetch it.

---

## 6. A camera tile that behaves

- Picture full-bleed; the name and an online dot **overlaid**, not stacked
  above it.
- The picture is not a control — let a click fall through to "open this
  camera", which is what a person expects from tapping a camera image.
- The empty state is designed, not a grey rectangle: an icon and the words "No
  picture" beat a hole.
- PTZ in the overlay, never on the tile.

## 7. What sits over a camera: the On camera view bubbles, and the room

A camera view shows, over each camera, a bubble for every resource the
publishing document marks **On camera view** (hint `cam`) in that camera's
room: the gate beside its camera, the porch light. Each is operable in place,
with its own control and its own hints — **Confirm** asks first, exactly as
it does anywhere else — and a press is drawn in flight until the product
confirms it. No resource the app picked as a stand-in, no action it made up.
`index.byHint('cam')`, filtered to the camera's zone, is the list.

The full view also gives the room at hand: one bubble per kind the camera's
zone holds (lights, shades, music, climate, scenes, security), the same
bubbles and state the room tiles carry, each opening the same panel over the
picture; a camera in a room adds one bubble for the global zone's scenes. The
bar holds the assistant, the PTZ control when the camera has PTZ, and a way
into the room. The full rule, placement included, is in `bli-app:ui`.
