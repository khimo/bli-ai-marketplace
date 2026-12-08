/**
 * The app's CHANGELOG.md, read for "What's new".
 *
 * The bundle ships it under a name carrying its content
 * (`changelog.<hash>.md`, found by `changelogSource` below), and refuses to
 * build without an entry for its version. An entry is a `##` heading naming the
 * version (`## 1.2.0`, `## [1.2.0] - date`, `## v1.2.0 — date`) and the
 * text under it: the same rule as the bundler's `findChangelogEntry`.
 *
 * The text comes from the bundle and is drawn as text, never as HTML. This
 * reads the little Markdown a changelog uses (list items, paragraphs,
 * emphasis) and drops the markup rather than rendering it.
 *
 * `createWhatsNew` is the rule every app follows, panel and TV alike: a device
 * that remembers no version remembers the running one and shows nothing;
 * after an update it shows every entry since the version last seen, once.
 * "Remembers no version" is a fresh install, a new browser or TV profile,
 * cleared storage — or an update from a version made before What's new.
 * Nothing tells them apart, so it never guesses: that last update does not
 * open What's new by itself, and its control is always there. The version
 * is remembered as the dialog opens, so leaving without closing it does not
 * show it again. Only the drawing differs.
 */

import { createEffect, createMemo, createSignal, untrack, type Accessor } from 'solid-js';

export interface ChangelogLine {
  readonly kind: 'item' | 'text';
  readonly text: string;
}

export interface ChangelogEntry {
  readonly version: string;
  /** The heading as written, without the `##`. */
  readonly title: string;
  readonly lines: readonly ChangelogLine[];
}

/** An entry's heading: `## ` at the start of a line, as the bundler's findChangelogEntry reads it. */
const HEADING = /^##[ \t]+(.*)$/;
/**
 * The version in it: a version a manifest may carry (the bundler's rule:
 * major.minor.patch, an optional prerelease, no leading zeros), optionally
 * as `v1.2.0` or `[1.2.0]`, then a space or the end of the heading.
 */
const VERSION = /^\[?v?((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?)\]?(?=[ \t]|$)/;
/** A subheading inside an entry (`### Added`): `#` three or more times, then a space, at the start of the line. */
const SUBHEADING = /^#{3,}[ \t]+(.*?)[ \t#]*$/;
/** Any other heading: no entry of ours (`# Changelog`). A `#123` is not a heading: it needs the space. */
const OTHER_HEADING = /^#{1,2}[ \t]/;

/** Markdown emphasis, code and links, reduced to their words. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\(([^)\s]*)\)/g, '$1 ($2)')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[^*\w])\*(?!\s)(.+?)\*(?!\w)/g, '$1$2')
    .replace(/`([^`]*)`/g, '$1')
    .trim();
}

/**
 * Every entry, in the order written (newest first, by convention).
 *
 * An entry is every line from its heading to the next `## ` heading, as the
 * bundler reads it, so any entry the bundler accepts is drawn: an entry of
 * `###` subheadings alone shows them, each as a line of its own.
 *
 * A list item (`-`, `*`, `+`, or `1.` / `1)`) is one item however many lines
 * it wraps onto: a line indented under it belongs to it, after a blank line
 * too, and so does an unindented line straight after it (Markdown's lazy
 * continuation). Its lines are joined before the markup is dropped, so
 * emphasis across the wrap holds. As in Markdown, a number other than 1
 * starts an item inside running text only as the next item of an ordered
 * list: a wrapped "… issue\n  73) …" stays one item. A paragraph starts at an
 * unindented line after a blank one.
 */
export function parseChangelog(text: string): ChangelogEntry[] {
  const entries: { version: string; title: string; lines: ChangelogLine[] }[] = [];
  let current: (typeof entries)[number] | undefined;
  let paragraph: string[] = [];
  let item: string[] | undefined;
  let ordered: number | undefined; // the open item's indent, when it is an ordered one
  let blank = false; // a blank line since the item's last line
  const flush = (): void => {
    if (current && item) current.lines.push({ kind: 'item', text: plain(item.join(' ')) });
    if (current && paragraph.length > 0) current.lines.push({ kind: 'text', text: plain(paragraph.join(' ')) });
    item = undefined;
    ordered = undefined;
    paragraph = [];
    blank = false;
  };
  for (const raw of text.split(/\r?\n/)) {
    const heading = HEADING.exec(raw);
    if (heading) {
      flush();
      const title = heading[1]!.trim();
      const version = VERSION.exec(title)?.[1];
      current = version === undefined ? undefined : { version, title: plain(title.replace(/^\[([^\]]*)\]/, '$1')), lines: [] };
      if (current) entries.push(current);
      continue;
    }
    if (!current) continue;
    const sub = SUBHEADING.exec(raw);
    if (sub) {
      flush();
      if (sub[1]!.trim() !== '') current.lines.push({ kind: 'text', text: plain(sub[1]!) });
      continue;
    }
    if (OTHER_HEADING.test(raw)) { flush(); continue; }
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(raw);
    const number = /^(\s*)(\d{1,9})[.)]\s+(.*)$/.exec(raw);
    // Inside running text (an item's or a paragraph's line, no blank since),
    // only a 1 or the next item of the open ordered list starts an item.
    const running = (item !== undefined && !blank) || paragraph.length > 0;
    const startsItem = number !== null
      && (!running || number[2] === '1' || (ordered !== undefined && number[1]!.length <= ordered));
    if (bullet) {
      flush();
      item = [bullet[1]!];
    } else if (number && startsItem) {
      flush();
      item = [number[3]!];
      ordered = number[1]!.length;
    } else if (raw.trim() === '') {
      if (item) blank = true;
      else flush();
    } else if (item && (/^\s/.test(raw) || !blank)) {
      item.push(raw.trim());
      blank = false;
    } else {
      if (item) flush();
      paragraph.push(raw.trim());
    }
  }
  flush();
  return entries.filter((entry) => entry.lines.length > 0);
}

/**
 * What changed since `lastSeen`, up to and including `running`.
 *
 * Entries are in the order written, newest first. When `lastSeen` is not in
 * the changelog, only the running version's entry: a guess at where the
 * history starts would show changes this person may have seen already.
 */
export function entriesSince(entries: readonly ChangelogEntry[], lastSeen: string, running: string): ChangelogEntry[] {
  if (lastSeen === running) return [];
  const from = entries.findIndex((entry) => entry.version === running);
  if (from < 0) return [];
  const to = entries.findIndex((entry) => entry.version === lastSeen);
  if (to < 0 || to < from) return [entries[from]!];
  return entries.slice(from, to);
}

/**
 * What opens by itself when the app starts, given the version this device
 * last saw (`null`: none stored).
 *
 * A device that stored nothing shows nothing, however many entries the
 * changelog has. It may be a fresh install (a new browser, a new TV
 * profile, cleared storage) or an update from a version made before What's
 * new, and nothing tells the two apart: opening on a guess would open it on
 * every fresh install of any app past its first release. The whole
 * changelog is one press away either way.
 */
export function firstShown(entries: readonly ChangelogEntry[], lastSeen: string | null, running: string): ChangelogEntry[] {
  if (lastSeen === null) return [];
  return entriesSince(entries, lastSeen, running);
}

const storageKey = (appId: string): string => `bli-whats-new:${appId}`;

// What this page has seen when the storage refused to keep it (private
// mode, a full quota): without it a remount would show it again. A reload
// still does — nothing outlives the page but the storage.
const seenThisPage = new Map<string, string>();

function readSeen(appId: string): string | null {
  const here = seenThisPage.get(appId);
  if (here !== undefined) return here;
  try { return localStorage.getItem(storageKey(appId)); } catch { return null; }
}
function writeSeen(appId: string, version: string): void {
  try { localStorage.setItem(storageKey(appId), version); } catch { seenThisPage.set(appId, version); }
}

export interface WhatsNew {
  /** The whole changelog; empty while loading, or when the app ships none. Tracked. */
  readonly entries: Accessor<readonly ChangelogEntry[]>;
  /** What is on screen now, or undefined when closed. Tracked. */
  readonly shown: Accessor<readonly ChangelogEntry[] | undefined>;
  /** Show the whole changelog. */
  readonly open: () => void;
  /** Close it and give focus back to what had it when it opened. (Opening already remembered the version as seen.) */
  readonly close: () => void;
}

/**
 * Where this app's changelog is, in order:
 *
 *   1. `published`: the `changelog` the gateway publishes in this app's
 *      `apps[]` entry (an absolute URL, `?v=<version>`). `null` while the
 *      gateway's document is still loading: wait, rather than fetch twice.
 *   2. the `<meta name="bli-changelog">` the bundler writes into index.html,
 *      resolved against the page: the same file, on a gateway that does not
 *      publish it.
 *   3. in development only (the Vite dev server serves the project's own
 *      CHANGELOG.md), `./CHANGELOG.md?v=<version>`.
 *
 * Never a fixed name in a build. The bundle names the changelog by its
 * content (`changelog.<hash>.md`) because the gateway serves an app's files
 * with a ten-year cache and revalidates only index.html: under one fixed URL
 * a device would keep the changelog it read first. With nowhere named, there
 * is no What's new — an app built before the bundle named it.
 *
 * @returns the URL to fetch; `undefined` for none; `null` to wait.
 */
export function changelogSource(published: string | null | undefined, version: string, dev: boolean = import.meta.env.DEV): string | null | undefined {
  if (published === null) return null;
  if (published) return published;
  const meta = typeof document === 'undefined'
    ? null
    : document.querySelector('meta[name="bli-changelog"]')?.getAttribute('content');
  if (meta) return new URL(meta, document.baseURI).href;
  return dev ? `./CHANGELOG.md?v=${encodeURIComponent(version)}` : undefined;
}

/**
 * The changelog the gateway publishes for this app, from the publishing
 * index (`useBli()`: `{ isLoading: isLoadingIndex(), index }`): `null` while it loads, `undefined` when the
 * gateway names none (an older gateway, or an app that has none).
 */
export function publishedChangelog(
  publishing: { readonly isLoading: boolean; readonly index: { readonly apps: readonly { readonly id: string; readonly changelog?: string | undefined }[] } },
  appId: string,
): string | null | undefined {
  if (publishing.isLoading) return null;
  return publishing.index.apps.find((app) => app.id === appId)?.changelog;
}

/**
 * Reads the changelog (`changelogSource`) and opens what changed after an
 * update. The last version seen is kept per app, in `localStorage` under
 * `bli-whats-new:<appId>`. `published` is followed as the gateway's document
 * arrives (`null` while it loads). Under an owner: the fetch is aborted with it.
 */
export function createWhatsNew(appId: string, version: string, published: Accessor<string | null | undefined> = () => undefined): WhatsNew {
  const [entries, setEntries] = createSignal<readonly ChangelogEntry[]>([]);
  const [shown, setShown] = createSignal<readonly ChangelogEntry[] | undefined>(undefined);
  // What had focus when it opened (its control, on demand): focus goes back
  // there on close, or a keyboard and a remote are left with no cursor.
  let opener: HTMLElement | null = null;
  const remember = (): void => {
    const active = typeof document === 'undefined' ? null : document.activeElement;
    opener = active instanceof HTMLElement && active !== document.body ? active : null;
  };
  const source = createMemo(() => changelogSource(published(), version));
  // Closed: focus goes back to the opener once the dialog is gone (an
  // effect's apply runs after the DOM update), never from close() itself,
  // which runs while the dialog is still up.
  let giveBack = false;
  createEffect(shown, (now) => {
    if (now !== undefined || !giveBack) return;
    giveBack = false;
    const back = opener;
    opener = null;
    if (back && back.isConnected) back.focus();
  });

  createEffect(source, (from) => {
    // Waiting for the gateway's document, or nowhere named: nothing to read.
    if (!from) return undefined;
    const controller = new AbortController();
    fetch(from, { signal: controller.signal, credentials: 'omit' })
      .then((response) => (response.ok ? response.text() : ''))
      .then((text) => {
        const parsed = parseChangelog(text);
        setEntries(parsed);
        const since = firstShown(parsed, readSeen(appId), version);
        // Seen as it opens, not as it closes: a viewer who leaves without
        // closing it has seen it, and must not get it on every start.
        writeSeen(appId, version);
        if (since.length > 0) { remember(); setShown(since); }
      })
      // Unreachable (offline, aborted): try again next start, say nothing now.
      .catch(() => undefined);
    return () => controller.abort();
  });

  return {
    entries,
    shown,
    open: () => { remember(); writeSeen(appId, version); setShown(untrack(entries)); },
    close: () => {
      giveBack = true;
      setShown(undefined);
    },
  };
}

/** Consecutive list items as one list, each paragraph on its own. */
export function blocks(entry: ChangelogEntry): { kind: 'items' | 'text'; texts: string[] }[] {
  const out: { kind: 'items' | 'text'; texts: string[] }[] = [];
  for (const line of entry.lines) {
    const last = out[out.length - 1];
    if (line.kind === 'item' && last?.kind === 'items') last.texts.push(line.text);
    else out.push({ kind: line.kind === 'item' ? 'items' : 'text', texts: [line.text] });
  }
  return out;
}
