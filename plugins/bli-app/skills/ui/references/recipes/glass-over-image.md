# Recipe: glass over a picture is dark glass

A plugin rule from a TV app built on this SDK; nothing here names that app's files. The owner's words (2026-12-02),
on a room tile's icon rail laid over the room's photograph: "looks great when the background image is dark but
terrible when the back image is white, we need that the crystal view use a dark mask", then "do that effect
reusable, the same effect should be applied to all the bars like this".

## The rule

1. **Any bar or bubble laid over imagery** (a room photograph, a live camera, cover art) uses ONE shared effect, not
   a tint of its own: the room tile's icon rail, a camera view's bar and bubbles, a PTZ pad, anything floating on a
   picture.
2. **Its base is dark.** White icons and text must read on a white picture as on a black one. A light glass
   (`rgba(255,255,255,.14)` over the picture) washes out over bright photos; never use it over imagery.
3. **Where the browser blurs** (`backdrop-filter`), the picture shows through blurred **and dimmed**
   (`brightness(<1)`, about 0.7), with a thin dark tint on top — never lightened. Keep saturation modest (≈1.3).
4. **Where it does not** (Chrome 68, the TV floor) **and on the low tier**, a darker flat tint, no blur: one blurred
   layer per bar over a moving picture costs every frame.
5. **Opt in with a class**, so every app element over a picture gets the same look: `.glass.glass--over-image`.

```css
.glass.glass--over-image {
  border-color: rgba(255, 255, 255, 0.14);
  background: linear-gradient(160deg, rgba(30, 28, 34, 0.66), rgba(14, 13, 17, 0.6));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 calc(var(--u) * 0.8) calc(var(--u) * 2.4) rgba(0, 0, 0, 0.3);
}
@supports ((-webkit-backdrop-filter: blur(1px)) or (backdrop-filter: blur(1px))) {
  .glass.glass--over-image {
    background: linear-gradient(160deg, rgba(24, 22, 28, 0.22), rgba(10, 9, 13, 0.3));
    -webkit-backdrop-filter: blur(18px) saturate(1.3) brightness(0.7);
    backdrop-filter: blur(18px) saturate(1.3) brightness(0.7);
  }
}
[data-tier="low"] .glass.glass--over-image {
  background: linear-gradient(160deg, rgba(30, 28, 34, 0.66), rgba(14, 13, 17, 0.6));
  -webkit-backdrop-filter: none;
  backdrop-filter: none;
}
```

## Test it

A browser check over every bar on a picture: every colour of its tint is dark (each channel ≤ 80 where its alpha is
above 0), and its `backdrop-filter` is `none` or carries a `brightness()` below 1. Look at it once with the picture
painted pure white: the icons must read.
