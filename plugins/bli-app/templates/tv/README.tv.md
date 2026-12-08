## A TV panel

This panel is declared `"inputs": ["remote"]` in `blapp.config.json`: it is
operated with a TV remote — the arrows, OK and Back — and runs on LG webOS 5,
whose browser is Chrome 68. On a gateway with the Home Control app choice,
the gateway offers it as a Home Control app for the TV's remote.

Try it with the keyboard: `npm run dev`, sign in as **demo / demo** (the
built-in bli-mockup), then the **arrow keys** move, **Enter** is OK, and
**Escape** or **Backspace** is Back. Prove it on Chrome 68 with
`/bli-app:verify`.

What is different from a normal panel:

| | |
|---|---|
| `src/tv/focus.ts` | `createRemoteNavigation()`: the arrows move focus between every focusable element by where they are drawn; Back presses an open dialog's `data-nav-back`, then goes to the screen. Mount it once, at the top |
| `src/tv/SessionScreens.tsx` | the sign-in and terms screens, drawn for a TV and a remote, in this app's design; "Keep me signed in" on by default (`keepSignedIn` in `App.tsx`) |
| `src/tv/WhatsNew.tsx` | "What's new" beside the title, and the changelog after an update, once: OK or Back closes it (the rule is `src/whatsNew.ts`, shared with every panel) |
| `src/tv/SignOut.tsx` | the sign-out mark in the corner, and its question (Back cancels) |
| `src/tv/keepAwake.ts` | `createKeepAwake()`: a muted 64×64 clip (`src/tv/keepawake.mp4`, imported so the build names it by its content) fills the screen behind the app whenever no video of the app's plays full screen — the only thing that holds off webOS's screen saver. An LG webOS 5 TV never plays a clip under 64×64 |
| `src/hints.ts` | the installer's published hints (Confirm, Compact, On scenes / camera view …), followed for every resource; exceptions only as the user wrote them, under "App rules on top of the published hints" |
| `src/press.ts` | `createPressFeedback()`: OK, a click or a tap shows it was pressed — `.is-pressed`, drawn last in `tv.css` |
| `src/media/LiveCamera.tsx` | the camera view's picture: MJPEG at once, HLS underneath once it plays (natively on webOS where it can, else hls.js loaded only then), the MJPEG closed after the handover; full screen it is the app's own video, so the keep-awake clip lets go |
| `src/App.tsx` | `CameraView`: over the live picture, a bubble for each resource marked "On camera view" in the camera's room, operable where it is, Confirm included |
| `src/tv/legacy.ts` | what the app's own libraries name that Chrome 68 lacks, beyond the SDK's polyfills; imported by `src/entry.ts` right after them, empty to start with |
| `src/panel/Effects.tsx` | the Effects setting (Auto / Full / Reduced), a `data-nav` tile at the foot of the screen: on webOS 5 the only reduced-motion switch. `src/entry.ts` applies the device profile before `start()` renders; the "Rendering tiers" section of `tv.css` draws what it changes |
| `src/tv/tv.css` | 10-foot sizes in `vmin`, so a box and what it holds scale together at any window shape, a safe margin for overscan, a focus ring you can see from the sofa |
| `vite.config.ts` | `build.target: 'chrome68'` |
| `test/tv.test.tsx` | remote navigation, Back, and a check that the stylesheet uses nothing Chrome 68 lacks |
| `test/remote.test.tsx` | every screen in `SCREENS`: each control reachable, no inline CSS Chrome 68 drops; sign-in, terms and sign-out with the keys |

Rules that keep it working on the TV:

- **Every control is a real `<button>`** (or field, or link). OK on a focused
  button is a click, and so is the Magic Remote's pointer — one handler for
  all three. A clickable `<div>` is unreachable, and the tests say so.
- **A dialog's Cancel/Close is `data-nav-back`**, so Back closes it.
- **Something always has focus**, and focus is drawn big. A screen with no
  focused element ignores the remote completely.
- **Back closes what is open** (return `true` from `onBack`). At the top
  level return `false`, so the TV can leave the app.
- **Chrome 68.** `npm run bundle` fails on newer *syntax*. Newer *CSS* and
  *runtime APIs* are not caught by the build: the stylesheet test refuses the
  CSS, and `src/tv/legacy.ts` says how to check the APIs.
- **One live stream at a time.** Tiles show snapshots; only the camera the
  viewer opened streams, through `LiveCamera`.

The `bli-app:tv` skill has the details.
