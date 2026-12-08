# Recipe: what the installer put "On camera view", above the camera

## The rule

1. **The hint is `hints.cam`, and it is tied to the zone.** The publishing
   document's specification: a resource with `cam` "should be shown
   together with the video cameras available in the same zone". Nothing in
   the document ties it to one camera, so every camera of that zone offers
   it; two cameras in one zone offer the same bubbles. Do not invent a finer
   link (by name, by order). The template's `onCameraView(resource)`
   (`src/hints.ts`) reads it.
2. **Any type may carry it.** Scenes and buttons at least (the spec's
   minimum), and lights and shades: an outdoor camera with the garden
   lights beside it, a room camera with its shades. Collect every
   non-hidden resource of the zone with `cam`, in published order, except
   the cameras themselves. A scene taken off the scenes view
   (`notOnScenesView`) still belongs here.
3. **Each is operated in place with its normal control, chosen by type and
   hints, never by name**: a MACRO or BUTTON its scene button (its own
   Confirm kept); a DIMMER, or a GPIO with `onDimmerView`, its light
   control; a SHADE, or a GPIO with `onShadeView`, its shade control; any
   other GPIO its on/off switch (never a scene button: that would send it a
   macro's FIRE). A type with no control small enough to sit on a camera (a
   thermostat, a renderer) is left out and the gap recorded; never fall
   back to firing it as a scene.
4. **Above the picture, wherever the camera is shown**: above each still in
   a list of cameras (as a sibling of the still's button, never nested
   inside it; stills keep their foot aligned when strips differ), and along
   the top of the live view. The bubbles wrap onto a second line rather
   than leaving the screen, keep clear of floating controls, and never
   cover the bar that closes the view.
5. **The live view's motion covers them**: put the strip and the bar in one
   layer that fades in after the picture grows and out before it shrinks
   (`motion-and-tiers.md`). Close keeps the remote's default focus; the
   bubbles are reachable from it.
6. **Nothing to offer: no strip.** An empty group draws nothing.
7. **Chrome 68**: no flexbox `gap` (margins instead); a strip that may
   scroll contains its overscroll.

```tsx
const bli = useBli();
/** What sits over this camera: its zone's resources marked On camera view, in published order. */
const beside = (camera: Resource) => bli.index.resourcesOf(camera.zone)
  .filter((r) => r.type !== 'CAMERA' && !r.hide && onCameraView(r));

<Show when={beside(props.camera).length > 0}>
  <div class="viewer__bubbles">
    <For each={beside(props.camera)}>{(resource) => <Bubble resource={resource} />}</For>
  </div>
</Show>
```

`Bubble` picks the control by rule 3 (scene button, light, shade, switch)
and draws nothing for a type it has no small control for. The TV template's
`CameraView` draws the strip (`.viewer__bubbles`).

FIXME: a type marked `cam` that has no small control here (a thermostat,
an alarm) draws no bubble yet, in this recipe and in the template alike.

Test it against a captured document with `cam` added to a light, a shade
and a scene of a zone that has a camera, and to one in a zone without a
camera (it must appear nowhere).
