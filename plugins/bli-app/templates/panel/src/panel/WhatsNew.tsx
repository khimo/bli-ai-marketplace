/**
 * "What's new": shown once after an update, and on demand.
 *
 * The rule (when it opens, what it shows, what is remembered) is
 * `createWhatsNew` in src/whatsNew.ts, shared with the TV template. This draws
 * it: a link in the app bar, and the changelog in a sheet. An app without a
 * changelog (an older bundle) shows neither.
 */

import { For, Show } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';

import { blocks, createWhatsNew } from '../whatsNew.js';

/** As `autofocus` would: focus once the element is in the page (a ref runs before it is inserted). */
const focusOnMount = (el: HTMLElement): void => { void Promise.resolve().then(() => { if (el.isConnected) el.focus(); }); };

/**
 * `published`: the changelog the gateway publishes for this app
 * (`publishedChangelog({ isLoading: isLoadingIndex(), index }, appId)` over
 * `useBli()`), `null` while it loads. Read as it changes.
 */
export function WhatsNew(props: { readonly appId: string; readonly version: string; readonly published?: string | null | undefined }): JSX.Element {
  // appId and version are fixed for the app's life; the published changelog is followed.
  const news = createWhatsNew(props.appId, props.version, () => props.published);
  return (
    <Show when={news.entries().length > 0}>
      <button type="button" class="appbar__whatsnew" onClick={() => news.open()}>
        What's new
      </button>
      <Show when={news.shown()}>{(shown) => (
        <Portal mount={document.body}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label="What's new"
               onClick={(event) => { if (event.target === event.currentTarget) news.close(); }}>
            <div class="sheet__card whatsnew">
              <h2>What's new</h2>
              <For each={shown()}>{(entry) => (
                <section class="whatsnew__entry">
                  <h3>{entry.title}</h3>
                  <For each={blocks(entry)}>{(block) => (
                    <Show when={block.kind === 'items'} fallback={<p class="whatsnew__text">{block.texts[0]}</p>}>
                      <ul><For each={block.texts}>{(text) => <li>{text}</li>}</For></ul>
                    </Show>
                  )}</For>
                </section>
              )}</For>
              <div class="sheet__actions">
                <button type="button" class="button" data-nav-back ref={focusOnMount} onClick={() => news.close()}>Got it</button>
              </div>
            </div>
          </div>
        </Portal>
      )}</Show>
    </Show>
  );
}
