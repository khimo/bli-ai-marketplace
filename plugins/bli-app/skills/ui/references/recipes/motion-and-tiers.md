# Recipe: transitions that degrade by tier

How an app moves between screens and opens dialogs so that the motion is
rich where the device carries it and cheap where it does not, driven by the
device profile (`references/performance.md` §4). Measured on Chrome 68 (LG
webOS 5) and Chromium.

## The rule

1. **One motion vocabulary per app, in one place.** Durations and easings
   live in one module and, with the same values, as CSS custom properties
   (`--motion-travel`, `--motion-enter`, `--motion-leave`, `--motion-panel`,
   `--motion-reduced`, `--ease-move`, `--ease-enter`, `--ease-leave`); a
   test holds the two equal. Suggested values (proven on Chrome 68): travel
   420 ms (the blur crossfades with it), enter 240 ms, leave 160 ms (shorter
   than an arrival), stagger 40 ms, panels 220 ms, the reduced crossfade
   150 ms; `cubic-bezier(0.2, 0.8, 0.2, 1)` to move and enter,
   `cubic-bezier(0.4, 0, 1, 1)` to leave.
2. **Every transition takes one of three paths, read from the device profile
   on `<html>` when it starts**, never from the browser's name and never
   cached:

   | Path | When | What it draws |
   |---|---|---|
   | `full` | `data-tier="high"` | the travel, and the effects that cost more (a picture blurring as it lands) |
   | `grow` | `data-tier="mid"` | the same travel and fades; no effect animated (layers drawn once) |
   | `fade` | `data-tier="low"`, `data-motion="reduced"`, or `prefers-reduced-motion` where the query exists | a short crossfade (`--motion-reduced`); nothing travels |

   ```ts
   type MotionPath = 'full' | 'grow' | 'fade';

   /** Read at the start of each transition: the tier may have stepped down since the last one. */
   export function motionPath(root: HTMLElement = document.documentElement): MotionPath {
     const reduced = root.dataset.motion === 'reduced'
       || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
     if (reduced || root.dataset.tier === 'low') return 'fade';
     return root.dataset.tier === 'mid' ? 'grow' : 'full';
   }
   ```

   It is a plain function called inside an event handler, not a tracked
   read: a transition already running keeps its path, the next one reads
   again. CSS animations follow the same rule:
   `[data-tier="low"] X, [data-motion="reduced"] X { animation: fade var(--motion-reduced) ease-out; }`
   for everything that slides in. Chrome 68 has no `prefers-reduced-motion`,
   so `data-motion` is the only switch there.
3. **Measured frames move the device, the next transition follows.** Call
   the profile's `pulse()` when a transition starts
   (`createDeviceProfile()` once in the component, `device.pulse()` in the
   handler), so its frames are measured; the SDK steps the tier down on slow
   windows and rewrites `data-tier`, and the path is read again at the next
   start. Effects: Full pins the top tier: no step-down there, by design.
4. **Transform and opacity only, `Element.animate`, chained on `onfinish` /
   `oncancel`.** Chrome 68 has no `Animation.finished`, and a cancel (the
   element was redrawn) raises no `finish`: count both as the end. Never
   wait on an animation that has already ended (its events will not come
   again). No timers for synchronisation; frames (`requestAnimationFrame`)
   where a layout must be read.
5. **A shared picture growing into a screen**: a clip box (`overflow:
   hidden`) scaled from the source rect to the target, the picture inside it
   counter-scaled to a uniform scale (the larger of the two: it covers the
   box). The inverse of an eased scale is not eased: sample both from the
   easing (13 points) and play them `linear` between samples. A non-uniform
   scale on the picture itself stretches it.
6. **Blur is never a filter animated per frame, and it progresses with the
   zoom.** Draw the picture once into a tiny canvas (64 × 36, a 2 px canvas
   blur where it costs nothing) and let the compositor draw it large: its
   smoothing is the blur. Put it, with the dimming, in a layer stacked over
   the sharp picture under the same transform, and crossfade it in through
   the whole travel on the travel's own curve, so the picture grows softer
   and darker as it grows and is never large and sharp (a crossfade that
   starts late shows flashes of the full image). Back runs it the other way:
   sharper and brighter as it shrinks. Use the same canvas for the
   destination's resting background, so the hand-over has no seam. A static
   blurred background costs the same on every tier, so the resting screen
   looks the same on every tier: tiers differ only in how they get there.
7. **Nothing heavy during the flight.** Start it once its picture is decoded
   (`img.decode()`, Chrome 64+; else `load`), with its box already drawn at
   the source rect, so no frame shows an empty box or a full-size layer.
   Mount the destination once the picture has landed (it is the
   destination's background meanwhile): Solid mounts a screen in one
   synchronous task, and a browser that does not keep the animation off the
   main thread stutters through it. Keep the destination behind a `<Show>`
   whose condition turns true on the landing's `onfinish`.
8. **Interruptible, from where it is.** Compute the current position from
   the animation's `currentTime` through the same easing that drew it,
   cancel, and animate back from there. Back mid-flight reverses; opening
   again mid-close reverses the other way; a key or a press (not Back)
   during an opening finishes it at once and then goes through.
9. **Focus for the remote.** The screen being left is taken out of the
   remote's reach (`aria-hidden`) only once the arriving screen exists to
   take the focus, or the remote parks focus on whatever is left outside and
   keeps it. The arriving screen is held invisible with no focus ring until
   it is shown. On the way back, focus returns to the element that opened
   it. Never move a focused node: on Chrome 68 a node moved among its
   siblings (a keyed `<For>` reordering) loses the focus.
10. **Every dialog opens and closes with one motion** (a sheet, a question,
    a quick panel, a camera view, a panel beside a screen, the terms):
    - open: on `full` the panel rises and scales (0.92) from the control
      that opened it, a share of the way (about a third, and never more than
      about 64 px: a hint of where it came from, not a zoom out of the
      button); on `grow` it scales (0.96) in place; on `fade` it
      crossfades. Its backdrop dims in step over the same duration
      (`--motion-panel`); the contents fade in once the panel has landed
      (`delay` = the panel's duration, `fill: both`). The opener is
      `document.activeElement` read in the dialog component's body, before
      the dialog takes focus;
    - the backdrop is dimmed, never blurred: a backdrop filter is too dear
      to animate on the floor, and a dimmer does the softening;
    - close mirrors it: the contents fade out, the panel goes back toward
      its opener with the backdrop, and the dialog leaves the page (and
      focus goes back) only on `onfinish`. Every way of closing (its
      button, Back, the history, the backdrop, a confirm) goes through one
      close, guarded against a second call;
    - a question's answer goes at the press (the intent within the frame);
      the question then leaves and is gone after its exit. A dialog with no
      contents of its own starts back at once; contents still fading in
      leave from the opacity they have reached;
    - a close while it is still opening turns the running animations round
      (`Animation.reverse()`, Chrome 68 has it) from where they are;
    - a dialog whose closing is decided elsewhere (terms accepted, a panel
      whose tab left) is shown by a flag that follows the condition one exit
      later: the `<Show>` reads the flag, and the flag turns false on the
      exit's `onfinish`;
    - start the opening before the dialog's first paint: from the
      component's body, a microtask after the render (`queueMicrotask`; the
      SDK's polyfills give it to Chrome 68) and, while the element is not
      yet in the document, at the start of each next frame (which comes
      before that frame's paint). **Not from `onSettled`**: it waits for
      every async read inside (a list under `<Loading>`), and a paint in
      between shows the CSS entrance and then a restart from transparent —
      a flash;
    - when the script animates it, the CSS entrance of those parts is
      switched off inline (`animation: none`), so the two never run
      together; without a profile the CSS entrance stays and a close is
      immediate;
    - drop each opening animation when it ends (`cancel()` on `onfinish`): a
      transform held by `fill` makes the panel the containing block of
      anything `position: fixed` inside it.
11. **Two screens at once only with a device profile.** Without
    `applyDeviceProfile` having run (the entry module, before `render()`),
    the route changes at once: nothing says what the device carries (and
    test environments stay synchronous).

## What the metric can see

rAF deltas are main-thread frames: a compositor-driven transform can stay
smooth while the main thread mounts a screen, and a clean rAF series does
not prove the GPU kept up. Headless Chrome 68 composites in software.
Measure on the real TV before calling a tier's effect "fine".

## Evidence

From a TV app's benchmark (production builds, bli-mockup, headless Chromium
and Chrome 68, remote keys; median [min-max] over 24 cycles per cell; the
before-build has no transitions):

| room open | before | top tier | middle | low / reduced |
|---|---|---|---|---|
| Chrome 68 1x, longest task (ms) | 64 [32-219] | 69 [41-211] | 65 [41-252] | 56 [33-179] |
| Chrome 68 4x, longest task (ms) | 267 [156-851] | 227 [156-608] | 210 [162-748] | 202 [142-1305] |
| Chrome 68 4x, key to settled (ms) | 325 | 1313 | 1228 | 543 |
| Chromium 4x, slow frames (> 25 ms) | 2 | 13 | 12.5 | 5 |

The longest main-thread task stays within the before-build's spread in
every cell (1x, 4x, 20x, open and close). Slow frames rise in software
compositing (both headless browsers) because the motion's own frames are
counted; the reduced path roughly halves them. A device stepped down
(Chromium 4x: high, mid, low within three openings) takes the cheaper path
on the next transition; Chrome 68 4x stepped down in one run of three, the
policy's 75 % of ten 250 ms windows being hard to fill with a one-second
transition and idle between: worth knowing before relying on the step-down
alone. Dialogs (a quick panel): the opening's longest task within the
before-build's spread; the close's rises (Chrome 68 4x median 49 → 54 ms,
Chromium 4x 16 → 30 ms), not yet traced; the entrance verified to play
once.

FIXME: no real TV run yet; every number above is software compositing.
