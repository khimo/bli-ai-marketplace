/**
 * What the panel looks like before it has anything to show: its own frame —
 * the app bar and the outline of a zone's rows — in a quiet tone.
 *
 * BliApp draws it from the session check until the first publishing document
 * is in (its `fallback`), and the panel draws it again when it mounts before
 * the document (the wait is bounded). On a slow TV that can be a second or
 * more: a skeleton of the real layout reads as "arriving", a blank screen or
 * a lone spinner as "stuck". Mounted once for the whole wait, so nothing in
 * it restarts.
 *
 * The blocks breathe on their opacity only (styles.css), and stop at the low
 * tier and under reduced motion.
 */

import { For } from 'solid-js';
import type { JSX } from '@solidjs/web';

const ROWS = [62, 48, 70, 54];

export function PanelSkeleton(): JSX.Element {
  return (
    <div class="shell skeleton" role="status" aria-busy="true" aria-label="Loading the house">
      <header class="appbar">
        <span class="skeleton__block skeleton__title" />
      </header>
      <main class="columns">
        <section class="zone">
          <span class="skeleton__block skeleton__heading" />
          <div class="zone__rows">
            <For each={ROWS}>{(width) => (
              <div class="row skeleton__row">
                <span class="skeleton__block" style={{ width: `${width}%` }} />
              </div>
            )}</For>
          </div>
        </section>
      </main>
    </div>
  );
}
