# Recipe: a set's mixed state as a pie

A plugin rule from a TV app built on this SDK; nothing here names that app's files. The owner's words (2026-12-02),
on the colour chip of an "All lights" row: "i love the dot with multiple colors/states … can we make it more like a
pie chart?", then "love the pi thing! … save whatever can be reusable also in the sdk, is a great concept".

## The concept

A control that acts on a SET of products (All, a group, Others; every speaker of a room; every shade of a floor)
often summarises their state in one small mark: a colour dot, an on/off lamp, a mode badge. When the members AGREE,
the mark is that one state. When they DIFFER, draw the mark as a **pie**: one slice per distinct state, each as wide
as the share of members in it. Three lights orange and one blue: three quarters orange, a quarter blue. The set's
mixture is read at a glance, with proportions, in the space of one dot.

Where it fits: the colour of a set of lights (the first use), on/off of a set (lit vs off, in the "on" colour and a
dim neutral), a thermostat group's modes (heat orange, cool blue, off neutral), shades open/closed/between. Where it
does not: a continuous value with no few distinct states (levels 0–100 — that is a bar, or a range), or a set of one.

## The rule

1. **Distinct states, counted.** Walk the members in their published order; a state equal to one already seen (the
   app's own "same" test — for colours, the same drawn RGB within the palette's collapse distance) adds one to its
   count, else it is a new slice. A member that reports nothing is not counted (no slice for "unknown"); if none
   reports, draw the control's empty mark, never an empty pie.
2. **One state: the plain mark.** A pie of one slice is a disc; draw the ordinary fill so the common case costs
   nothing.
3. **Several: slices clockwise from 12 o'clock, in the order first seen**, each `count / total × 360°`. Cap the slices
   (six read; more is noise) — the rest are left out, not merged into a misleading "other" colour.
4. **SVG, never `conic-gradient`.** Chrome 68 (the TV floor) has no conic-gradient. An inline `<svg viewBox="0 0 32
   32">` of `<path>` wedges, clipped by the round mark (`overflow: hidden; border-radius: 50%`), scaled by CSS.
5. **A hairline between slices** in the surface's dark (`stroke: rgba(20,18,24,.55); stroke-width: 1.2`), so two near
   states stay apart, and the mark keeps its usual border.
6. **The mark is still the button** it was (it opens the set's dialog) and keeps its spoken name; the pie is
   `aria-hidden`. A screen reader hears the mixture in words where it matters ("Mixed" on the wheel, "2 of 4 on").
7. **In flight it breathes like the plain mark** (the optimistic-intent rule), stilled on the low tier.

## The geometry (copy it into the app; the SDK draws nothing)

```ts
export interface PieSlice { readonly fill: string; readonly from: number; readonly to: number; readonly d: string }

const R = 16; // a 32×32 box
const num = (x: number): string => { const r = Math.round(x * 100) / 100; return String(r === 0 ? 0 : r); };
const onRim = (deg: number): string => {
  const a = (deg * Math.PI) / 180;
  return `${num(R + R * Math.sin(a))} ${num(R - R * Math.cos(a))}`;
};

/** One slice per part, in order, each its share of `count`, clockwise from the top. */
export function pieSlices(parts: readonly { readonly fill: string; readonly count: number }[]): PieSlice[] {
  const counted = parts.filter((p) => p.count > 0);
  const total = counted.reduce((n, p) => n + p.count, 0);
  if (total === 0) return [];
  // A lone part is the whole disc: two half arcs (an arc whose ends meet draws nothing).
  if (counted.length === 1) return [{ fill: counted[0]!.fill, from: 0, to: 360, d: `M${R} 0 A${R} ${R} 0 1 1 ${R} ${2 * R} A${R} ${R} 0 1 1 ${R} 0 Z` }];
  let at = 0;
  return counted.map((p) => {
    const from = at;
    const to = at + (p.count / total) * 360;
    at = to;
    return { fill: p.fill, from, to, d: `M${R} ${R} L${onRim(from)} A${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${onRim(to)} Z` };
  });
}
```

```tsx
<span class={['swatch', { 'swatch--pie': slices().length > 1 }]} style={slices().length > 1 ? {} : { 'background-color': only() }}>
  <Show when={slices().length > 1}>
    <svg class="pie" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <For each={slices()}>{(slice) => <path class="pie__slice" d={slice.d} fill={slice.fill} />}</For>
    </svg>
  </Show>
</span>
```

```css
.swatch--pie { position: relative; overflow: hidden; }            /* .swatch is already a bordered circle */
.pie { position: absolute; top: 0; left: 0; display: block; width: 100%; height: 100%; }
.pie__slice { stroke: rgba(20, 18, 24, 0.55); stroke-width: 1.2; stroke-linejoin: round; }
```

## Test it

- The geometry as a pure function: 3:1 gives `[0,270]` and `[270,360]` with the large-arc flag on the first; equal
  thirds; one part is a full disc; nothing counted is `[]`.
- The control: a set of two lights in two colours draws two `.pie__slice` paths with those fills, in member order,
  and no background on the mark; a set in one colour draws the plain fill and no SVG.
