# Recipe: a level bar's last 24 px at either end set its min and max

The owner's rule: "all the sliders from 0 to 100 should have the borders as
0% - 100%: if I press on the last 24 pixels of the slider it moves to 0 or
to 100 depending on the side, and 1-99 in the middle of that".

1. **Every bar a pointer sets, but a volume** (a light's level, a shade's
   position, a colour, a setpoint; rule 8) goes through one pure function from where
   the pointer lands to the value: a custom bar and a native
   `<input type="range">` alike (for the native one, take the value under
   the pointer by the same function on `input` and `change` while a pointer
   is down; keys keep the browser's own).
2. **End zones:** within `END_ZONE_PX` = 24 CSS px of the left end, exactly
   the bar's minimum; of the right end, exactly its maximum. One constant
   at every viewport. A bar under three end zones wide gives each end a
   third of it, so a middle always exists.
3. **The middle** maps linearly onto `min + unit .. max - unit` in equal
   shares, one per value: its first pixel is 1, its last 99, at every
   width. `unit` is 1, or the bar's step when finer (0.5 on a half-degree
   setpoint). A drag across the boundary moves on into the end value.
4. **The ends are the declared range**, never a type's: a dimmer's 0..100
   or its published levelMin / levelMax, a thermostat's published limits.
5. **Measure the bar as drawn.** A press feedback that scales the pressed
   control on pointerdown is already in the client rect inside that
   handler, before the frame is painted. Map the rect back through the
   scale about the pressed element's centre, or a touch 25 px from a phone
   bar's end reads as the end zone.
6. **Keys are not this:** arrows and the D-pad keep their step; aria
   min/max/now are unchanged.
7. **A group bar (All, a group, Others): dragged, relative; tapped at an
   end, absolute.** A drag moves each member by the same step from where
   it was, clamped, even when it ends in an end zone. A plain tap (no
   drag, a few px of slop) inside an end zone sets every member to its own
   declared min or max (a switch off/on, a dimmer its levelMin/levelMax, a
   shade 0/100 or lowered/raised); one already there is sent nothing. The
   bar tells its owner `{ tap, end }`; the owner picks.
8. **Volume never snaps to its ends.** A bar that sets a product's volume
   (its declared volume command) maps its whole length linearly, rounded to
   its step: no end zones, no absolute tap. Decide by what the bar sets,
   never by a type name, and guard it with a test that finds every volume
   bar.

Test the function as a table (both edges, each end zone's last pixel, 1 and
99 one pixel into the middle of a phone-sized bar, a short bar, a 0..90 and
a half-degree range, width 0), every bar through it (ends, just inside, keys
unchanged, a bar scaled in its pointerdown), a group bar (tap at each end
absolute, a drag into an end relative), a volume bar linear, and in a
browser at 375 and 1920, mouse and touch, Chrome 68 included.

```ts
export const END_ZONE_PX = 24;

export function levelAt(p: { x: number; width: number; min: number; max: number; unit?: number }): number {
  const unit = p.unit !== undefined && p.unit > 0 ? p.unit : 1;
  if (!(p.width > 0) || !(p.max > p.min)) return p.min;
  const end = Math.min(END_ZONE_PX, p.width / 3);
  if (p.x <= end) return p.min;
  if (p.x >= p.width - end) return p.max;
  const lo = p.min + unit;
  const hi = p.max - unit;
  if (hi < lo) return p.x < p.width / 2 ? p.min : p.max;
  const values = Math.round((hi - lo) / unit) + 1;
  const f = (p.x - end) / (p.width - 2 * end);
  const v = lo + Math.min(values - 1, Math.floor(f * values)) * unit;
  return Math.min(hi, Math.max(lo, Math.round(v * 1e6) / 1e6));
}
```
