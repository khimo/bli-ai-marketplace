# Recipe: the house bar holds the global scenes, not actions the app invents

## The rule

1. **What belongs to the whole house is what the publishing document puts
   in the global zone.** That zone is the one published with `special:
   true` (`zone.special`; `index.globalZone()` for the first). Never find
   it by the name "global": the installer can rename it. With several
   units, every unit's global zone counts (the publishing document's
   specification: the global zone "must be merged from all BLGW units"), in
   published order.
2. **Its scenes are the house's scenes.** A MACRO or BUTTON there, not
   `hide`, and on the scenes view (`onScenesView(resource)` from the
   template's `src/hints.ts`: `!hints.notOnScenesView` for those two
   types). Each is drawn with the same scene control as in a room, so it
   keeps its own Confirm (`asksFirst(resource)`), press feedback and
   in-flight mark, and it is done only when the gateway acknowledges it.
   Leave out a GPIO put on the scenes view (`hints.onScenesView`) unless the
   app sends it what it declares: a scene control that fires a macro would
   send it FIRE.
3. **No house-wide action the installer did not publish.** "Close all
   shades", "All music off", "All lights off" are the app deciding what a
   house-wide button does: leave them out. If the house needs one, the
   installer makes it a global scene, and it then appears by rule 2. The
   same holds for a room summary: it shows the room's published scenes and
   resources, never a group action the app made up.
   `/bli-app:audit` asks about a label that names
   one (`invented-group-action`). A device-group card's "All" row is not an
   invented action: it is the card's own rule.
4. **Other global resources follow the same test.** An alarm in the global
   zone is the house's alarm and may sit in the bar; an alarm published in a
   room belongs to that room. House-wide navigation that sends no command
   (the house's cameras) and a read-only live summary line are not invented
   actions and may stay.
5. **Degrade honestly.** A house whose global zone has no visible scene
   shows none: no placeholder, no stand-in picked from a room. A real
   gateway was seen publishing its global zone's default macro with `hide:
   true`.
6. **Remote order is published order**: the scenes left to right as
   published, then the other chips. The bar wraps rather than scrolls on a
   narrow screen.

```tsx
const bli = useBli();
// Tracked reads of the live document: a republished document redraws the bar.
const globalZones = () => bli.index.areas.flatMap((area) => bli.index.zonesOf(area.name)).filter((zone) => zone.special);
const houseScenes = () => globalZones().flatMap((zone) => zone.resources)
  .filter((r) => (r.type === 'MACRO' || r.type === 'BUTTON') && !r.hide && onScenesView(r));

<nav class="house-bar" aria-label="House">
  <For each={houseScenes()}>{(scene) => <SceneButton scene={scene} />}</For>
  <Show when={hasCameras()}><button type="button" class="chip" onClick={openCameras}>Cameras</button></Show>
</nav>
```

`SceneButton` is the app's one scene control (Confirm, press feedback, the
in-flight mark), the same as in a room.

Test it against a captured document with the fields an installer changes
(unhide the global macro, move an alarm into the global zone) named in the
test, and a renamed global zone.
