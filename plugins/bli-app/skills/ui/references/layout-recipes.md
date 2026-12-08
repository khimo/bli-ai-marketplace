# Layout recipes

Three shapes that cover most panels, with the parts that are easy to get wrong
marked.

---

## 1. The shell

```tsx
<div class="shell">
  <Show when={props.background}>{(url) => (<>
    <div class="shell__background" style={{ 'background-image': `url(${url()})` }} />
    <div class="shell__veil" />
  </>)}</Show>
  <header><AppBar … /></header>
  {props.columns}
</div>
```

Solid's `style` object takes CSS property names as CSS writes them
(`'background-image'`), not camelCase.

```css
.shell { position: relative; display: flex; flex-direction: column;
         height: 100vh; height: 100dvh; overflow: hidden; }
.shell__background, .shell__veil { position: absolute; inset: 0; z-index: 0;
                                   pointer-events: none; }
/* Name the children that must sit ABOVE the photo. A generic `> *` sweeps the
   background layers up with them. */
.shell > header, .shell > .columns { position: relative; z-index: 1; }
```

The veil is a flat colour over the photo, not an opacity on the photo — text
contrast then does not depend on what the photograph happens to look like.

---

## 2. Resizable columns, collapsing to a stack

```tsx
let frame!: HTMLDivElement;   // a ref is the element itself, assigned once
<div class="columns" ref={frame}
     style={{ 'grid-template-columns': `${left()}px 20px minmax(0, 1fr) 20px ${right()}px` }}>
  {leftColumn}{grip('left')}{centre}{grip('right')}{rightColumn}
</div>
```

- **`minmax(0, 1fr)`**, never bare `1fr`. See the skill body.
- The two 20px tracks are the grips; the drag clamp must reserve them
  (`box.width - other - MIN - 40`), or the columns fight the grid.
- **Pointer events with capture on the grip**, plus `role="separator"`,
  `aria-orientation="vertical"` and a label.

```css
.columns { flex: 1; min-height: 0; display: grid; overflow: hidden; }
.column  { display: flex; flex-direction: column; min-height: 0; min-width: 0;
           overflow: hidden; }
.column__body { flex: 1; min-height: 0; overflow: hidden auto;
                padding: 0 var(--space-2) max(var(--space-4), env(safe-area-inset-bottom)); }
```

`min-height: 0` on both is what lets an inner scroller actually scroll instead
of growing the page.

### Stacking

One media query, one component:

```tsx
import { createSignal, onSettled, type Accessor } from 'solid-js';

/** Whether the layout stacks: an accessor, owned by the caller's owner. */
export function createStacked(): Accessor<boolean> {
  const [stacked, setStacked] = createSignal(window.innerWidth < 900);
  onSettled(() => {
    // jsdom, and any browser old enough, may not have it. A panel that cannot
    // ask stays in the layout it started in rather than throwing.
    if (typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 899px)');
    const update = () => setStacked(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  });
  return stacked;
}
```

Read `stacked()` where it is drawn (`<Show when={stacked()} fallback={…}>`):
the component runs once, and only that binding follows the query.

Two components for two widths would be two places to fix every bug. One
component, one query.

When stacked, **reorder by importance** rather than keeping the column order:
what is playing first, what to play next, everything else last.

---

## 3. A picker in the header

When a layout gives the screen to one thing, the way to the others has to be
somewhere always visible.

```tsx
<button type="button" aria-haspopup="listbox" aria-expanded={open()} onClick={() => setOpen(!open())}>…</button>
<Show when={open()}>
  <ul role="listbox" aria-label="Experiences">…<button role="option" aria-selected … /></ul>
</Show>
```

**Close it on an outside pointerdown**, not only on choosing something — a
dropdown that only closes by choosing is a trap on a panel with no Escape key
in reach:

```tsx
// Compute tracks `open`; apply listens while it is true and returns its cleanup.
createEffect(open, (isOpen) => {
  if (!isOpen) return;
  const away = (e: PointerEvent) => { if (!frame.contains(e.target as Node)) setOpen(false); };
  window.addEventListener('pointerdown', away);
  return () => window.removeEventListener('pointerdown', away);
});
```

---

## 4. A tile

```tsx
<div class={['tile', { 'tile--selected': props.selected }]} role="button" tabindex="0"
     aria-pressed={props.selected} aria-label={`${props.name} in ${props.zone}`}
     {...swipe.handlers}
     onClick={() => { if (swipe.consumeClick()) return; props.onActivate(); }}
     onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); props.onActivate(); } }}>
  <Show when={props.background}><span class="tile__veil" /></Show>
  <div class="tile__row">
    <Artwork class="tile__art" src={props.art} fallback="music" />
    <span class="tile__text">
      <span class="tile__name">{props.name}</span>
      <span class="tile__zone">{props.zone}</span>
      <span class="tile__status">{props.status}</span>
    </span>
    <span class="tile__badges">{props.badges}</span>
  </div>
  <div onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
    <VolumeSlider … />
  </div>
</div>
```

`props.x` is read where it is drawn; never `const { name } = props`, which
freezes the first value. `class` takes a string, an object or an array of
both; `tabindex` and the other attributes are spelt as HTML spells them.

- The inner control **stops propagation on `pointerdown`**, so the tile's swipe
  never starts when the finger landed on the slider.
- `aria-label` disambiguates: several tiles show the same product name in
  different roles, and a test (or a screen reader) needs to tell them apart.
- Artwork goes through a component that falls back to a glyph on `onError` —
  provider art URLs expire, and a broken `<img>` reads as a broken panel.

---

## 5. Empty and error states

```tsx
<Empty title="No experiences"
       hint="Every product is set to Speaker or Hidden. Settings › Products decides which ones can start an experience." />
```

Say **what is true** and **where to change it**. "No data" is not a state, it
is a shrug. And an empty *result* is not an empty *library* — a lapsed cloud
link says so in its own words.
