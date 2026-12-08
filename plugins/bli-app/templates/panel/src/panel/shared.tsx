/**
 * The small pieces every screen uses.
 *
 * They are here rather than in the SDK because the SDK ships no components on
 * purpose: it describes, the app renders. Grow this file; do not scatter
 * private copies of a chip or an icon into individual screens, which is where
 * the ugliest drift comes from.
 */

import { createSignal, createEffect, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';

/**
 * An icon, drawn as a CSS mask so it inherits `currentColor`.
 *
 * An `<img>` would not, which is why a panel that used one needed a filter per
 * theme and a second one for icons sitting on the accent colour. Never inline
 * an `<svg>`: the per-app CSP carries no 'unsafe-inline'. A `data:` URI mask is
 * fine — `img-src` allows `data:`. A missing icon paints NOTHING rather than a
 * coloured block, which reads as "broken icon" and sends you hunting through CSS.
 */
export function Icon(props: { readonly src: string; readonly size?: 'sm' | 'md' | 'lg'; readonly title?: string }): JSX.Element {
  return (
    <Show when={props.src}>
      <span
        class={['icon', { 'icon--sm': props.size === 'sm', 'icon--lg': props.size === 'lg' }]}
        style={{ '--icon': `url("${props.src}")` }}
        role={props.title ? 'img' : 'presentation'}
        aria-label={props.title}
        aria-hidden={props.title ? undefined : 'true'}
      />
    </Show>
  );
}

/**
 * Artwork, or the glyph that stands in for it.
 *
 * Provider art URLs expire, and an `<img>` with no `onError` renders the
 * browser's broken-image icon — which looks like the panel is broken rather
 * than the link.
 */
export function Artwork(props: { readonly src: string | undefined; readonly class: string; readonly fallback: JSX.Element }): JSX.Element {
  const [broken, setBroken] = createSignal(false);
  // A new picture gets its own chance.
  createEffect(() => props.src, () => { setBroken(false); });
  return (
    <Show when={props.src && !broken()} fallback={<span class={props.class} style={{ display: 'grid', 'place-items': 'center' }}>{props.fallback}</span>}>
      <img class={props.class} src={props.src} alt="" decoding="async" onError={() => setBroken(true)} />
    </Show>
  );
}

/**
 * An empty state that says what is true and where to change it.
 *
 * "No data" is not a state, it is a shrug.
 */
export function Empty(props: { readonly title: string; readonly hint?: string | undefined }): JSX.Element {
  return (
    <div class="empty">
      <strong>{props.title}</strong>
      <Show when={props.hint}><span>{props.hint}</span></Show>
    </div>
  );
}
