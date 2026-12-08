/**
 * "What's new" on a TV: what changed, once after an update, and on demand.
 *
 * The rule is the panel's (`createWhatsNew` in src/whatsNew.ts): a fresh install
 * shows nothing, an update shows every entry since the version last seen,
 * once. This draws it for a remote:
 *
 *   · "Got it" holds focus, so OK closes it, and it is `data-nav-back`, so
 *     Back closes it too — either way the version counts as seen;
 *   · the text above it is focusable, so Up lands on it and up/down scroll a
 *     long changelog before focus moves on (focus.ts);
 *   · "What's new" is a quiet control on the main screen, reached with the
 *     arrows like any other.
 *
 * The changelog is the bundle's text, drawn as text, never as HTML.
 */

import { For, Show } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';

import { blocks, createWhatsNew } from '../whatsNew.js';

/**
 * `published`: the changelog the gateway publishes for this app
 * (`publishedChangelog({ isLoading: isLoadingIndex(), index }, appId)` over
 * `useBli()`), `null` while it loads. Read as it changes.
 */
export function TvWhatsNew(props: { readonly appId: string; readonly version: string; readonly published?: string | null | undefined }): JSX.Element {
  // appId and version are fixed for the app's life; the published changelog is followed.
  const news = createWhatsNew(props.appId, props.version, () => props.published);
  return (
    <Show when={news.entries().length > 0}>
      <button type="button" data-nav="" class="tv__whatsnew" onClick={() => news.open()}>
        What's new
      </button>
      {/* At the top of the page, like every dialog here: nothing around the
          header can clip it or sit above it. */}
      <Show when={news.shown()}>{(shown) => (
        <Portal mount={document.body}>
          <div class="session session--over" role="dialog" aria-modal="true" aria-label="What's new">
            <div class="session__card session__card--wide">
              <h1 class="session__title">What's new</h1>
              <div class="whatsnew__text" tabindex={0}>
                <For each={shown()}>{(entry) => (
                  <section class="whatsnew__entry">
                    <h2>{entry.title}</h2>
                    <For each={blocks(entry)}>{(block) => (
                      <Show when={block.kind === 'items'} fallback={<p>{block.texts[0]}</p>}>
                        <ul><For each={block.texts}>{(text) => <li>{text}</li>}</For></ul>
                      </Show>
                    )}</For>
                  </section>
                )}</For>
              </div>
              <button type="button" class="session__primary" data-nav-default="" data-nav-back="" onClick={() => news.close()}>
                Got it
              </button>
            </div>
          </div>
        </Portal>
      )}</Show>
    </Show>
  );
}
