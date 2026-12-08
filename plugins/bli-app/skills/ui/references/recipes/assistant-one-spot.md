# Recipe: the assistant button has one spot

A plugin rule from a TV app built on this SDK; nothing here names that app's files. The owner's words (2026-12-02):
"the assistant icon should be ideally positioned in the very same spot of the viewport across the whole ui, minimum
pixel differences to adapt are tolerated, but conceptually the icon is in the same corner across the whole app", and
for the SDK: "when an agent icon is present, try to keep it always in the same position of the viewport across the ui
unless the user requests it differently".

## The rule

1. **One spot.** The assistant button's centre is on the same point of the viewport on every screen that shows it —
   the house, a room, Now playing, a camera view, any full-screen layer — within a few pixels (4 px is a good bound),
   and at the same size. The home screen's floating button defines the spot (a bottom corner, at the dock's inset).
2. **Bars make room; they do not carry it.** A bottom bar ends before the button's column and stands on the same
   line (its centre on the button's). A button drawn as a cell of a centred bar moves with the bar's width: in the
   app this came from, 347 px off its spot at 1920×1080.
3. **A full-screen layer keeps it floating.** A layer that is a place of its own (Now playing, a camera view) marks
   itself so the floating button is drawn inside it, on its spot, and the remote's arrows reach it from inside the
   layer's modal scope. A dialog over the page (a sheet, a quick panel) may hide the button, never move it.
4. **Things that must not sit on that spot move away**: a camera view's ✕ goes to the opposite (top) corner in the
   button's column; a bar's last control ends a gap before it.
5. **Only the app's owner changes the spot.** An app that wants another corner chooses it once, for every screen.

## Solid shape

```tsx
// The floating button, drawn inside the top layer while that layer keeps it.
const underDialog = createMemo(() => {
  const c = cover();
  return !!c && !c.classList.contains('chat') && !c.hasAttribute('data-assistant-floats');
});

// A full-screen layer that keeps it:
<div class="np" role="dialog" aria-modal="true" data-assistant-floats="">…</div>
```

```css
.mic--floating { position: fixed; right: var(--dock-right); bottom: var(--dock-bottom); }
/* A centred bar keeps the button's column free on both sides; a full-width one ends before it. */
.has-floating-mic .np__tabs { max-width: calc(100% - 2 * var(--dock-room)); }
```

No `backdrop-filter`, `transform` or `filter` on the layer that holds the floating button: any of them makes the
layer the containing block of a `position: fixed` child, and the button lands on the layer's corner, not the
window's.

## Verify

On every screen that shows the button, at several sizes (390×844, 820×1180, 1280×720, 1920×1080): its centre and size
against the home screen's within the bound, and no control that stays put (outside a scrolling body) under its box.
Measure with `getBoundingClientRect`, never by eye.
