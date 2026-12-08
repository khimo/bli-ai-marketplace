/**
 * Browsing content for one RENDERER: tabs, a search, and Play.
 *
 * The tabs are the SDK's `browseTabs`: the provider types the RENDERER
 * searches itself, then those a standalone CONTENT_PROVIDER searches for it
 * (its visible SOURCEs play them), radio last. Never build them from
 * `contentProviderTypes` or `providerType` yourself, never search on another
 * product, never show a CONTENT_PROVIDER as a device. A search goes through
 * the RENDERER's address and the SDK sends it to the tab's host; Play always
 * goes to the RENDERER.
 *
 * The results are an async read: pending under <Loading> until the first
 * page (the last results stay while a new search is out), a first page that
 * fails under <Errored>. Every page status is drawn in words: "nothing
 * found" is only for a page that really is empty.
 *
 * The results can run to hundreds (More asks for the next page), so they are
 * virtualized: only the rows in view are in the page. The row that holds the
 * focus is always rendered, and rendered LAST (createVirtualizer's
 * `focused`): on Chrome 68 a keyed <For> that moves a focused row among its
 * siblings blurs it. The DOM order is then not the visual order, so each row
 * carries its position (`aria-posinset`, `aria-setsize`) and the remote moves
 * by where rows are drawn, never by DOM order.
 */

import { createMemo, createSignal, Errored, flush, For, Loading, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import {
  createContentBrowse,
  createContentPlayer,
  createContentProvider,
  type ContentBrowseQuery,
  type ResourceAddress,
} from '@khimo/bli-app';

import { createVirtualizer } from '@khimo/bli-app/virtual';

import { Empty } from './shared.jsx';

/** A result row's height, in px: fixed, so no row needs measuring (styles.css, .browse__results li). */
const ROW_PX = 44;

export function Browse(props: { readonly address: ResourceAddress }): JSX.Element {
  const provider = createContentProvider(() => props.address);
  const tabs = createMemo(() => provider.browseTabs.filter((tab) => tab.canSearch));
  const [active, setActive] = createSignal<string | undefined>(undefined);
  const [term, setTerm] = createSignal('');
  const [submitted, setSubmitted] = createSignal('');
  const tab = createMemo(() => tabs().find((entry) => entry.providerType === active()) ?? tabs()[0]);
  const query = (): ContentBrowseQuery | undefined => {
    const current = tab();
    return current !== undefined && submitted() !== '' ? { mode: 'search', providerType: current.providerType, filter: submitted() } : undefined;
  };
  const results = createContentBrowse(() => props.address, query, { pageSize: 20 });
  const player = createContentPlayer(() => props.address);
  const items = () => results.items ?? [];
  const [focused, setFocused] = createSignal<number | undefined>(undefined);
  let scroller: HTMLDivElement | undefined;
  const rows = createVirtualizer<HTMLDivElement, HTMLLIElement>({
    count: () => items().length, focused, getScrollElement: () => scroller ?? null, estimateSize: () => ROW_PX, overscan: 4,
  });
  // A row took the focus (a click, the remote): keep it rendered, last. Its
  // index is set and flushed before anything scrolls it.
  const onFocusIn = (event: FocusEvent): void => {
    const row = (event.target as HTMLElement | null)?.closest?.('[data-index]');
    const at = row ? Number(row.getAttribute('data-index')) : NaN;
    if (Number.isInteger(at) && at !== focused()) { setFocused(at); flush(); }
  };

  return (
    <Show when={tab()}>{(current) => (
      <section class="browse" aria-label="Browse">
        <div class="row__commands" role="tablist" aria-label="Provider">
          <For each={tabs()}>{(entry) => (
            <button type="button" role="tab" class="button button--small"
                    aria-selected={entry.providerType === current().providerType ? 'true' : 'false'}
                    onClick={() => { setActive(entry.providerType); setSubmitted(''); }}>
              {entry.label}
            </button>
          )}</For>
        </div>
        <Show when={current().standalone}>
          <p class="muted">Searching {current().host.name} · plays on {props.address.name}</p>
        </Show>
        <form onSubmit={(event) => { event.preventDefault(); setSubmitted(term().trim()); }}>
          <input type="search" value={term()} aria-label={`Search ${current().label}`} placeholder={`Search ${current().label}`}
                 onInput={(event) => setTerm(event.currentTarget.value)} />
        </form>
        <Show when={submitted() !== ''}>
          <Errored fallback={() => <Empty title="Could not load" />}>
            <Loading fallback={<p class="muted" role="status">Searching…</p>}>
              <Show when={results.needsReauth}><Empty title="This provider needs signing in again" /></Show>
              <Show when={results.status === 'unsupported'}><Empty title="Not available on this product" /></Show>
              <Show when={results.status === 'failed'}><Empty title="Could not load" /></Show>
              <Show when={results.status === 'empty'}><Empty title="Nothing found" /></Show>
              <div class="browse__scroll" ref={(el) => { scroller = el; }} onFocusIn={onFocusIn}>
                <ul class="browse__results browse__results--virtual" style={{ height: `${rows.totalSize()}px` }}>
                  <For each={rows.items()} keyed={(row) => row.key}>{(row) => (
                    <Show when={items()[row().index]}>{(item) => (
                      <li data-index={row().index} aria-posinset={row().index + 1} aria-setsize={results.total ?? items().length}
                          style={{ transform: `translateY(${row().start}px)` }}>
                        <span>{[item().name, item().artist].filter(Boolean).join(' · ')}</span>
                        <button type="button" class="button button--small" aria-label={`Play ${item().name}`}
                                onClick={() => { void player.play(item()).catch(() => undefined); }}>
                          Play
                        </button>
                      </li>
                    )}</Show>
                  )}</For>
                </ul>
              </div>
              <Show when={results.hasMore}>
                <button type="button" class="button button--small" onClick={() => results.loadMore()}>More</button>
              </Show>
            </Loading>
          </Errored>
        </Show>
      </section>
    )}</Show>
  );
}
