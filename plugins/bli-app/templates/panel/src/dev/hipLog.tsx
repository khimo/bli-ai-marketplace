/**
 * The HIP log: every line on the wire, in the dev build only.
 *
 * When something "does nothing" on a real gateway, the question is always
 * the same — what did the app send, and what came back? Asking the user to
 * dig WebSocket frames out of DevTools is slow, and they are hard to copy.
 * This shows the lines in the page instead, newest last, with Copy:
 *
 *   > c Living/Main/RENDERER/Beosound/ADD_ITEM?ID=…&PROVIDER_TYPE=…&…
 *   < e OK c Living/Main/RENDERER/Beosound/ADD_ITEM?… 1
 *
 * Put the line we sent beside the command's declared arguments (scripts/srt.mjs)
 * before suspecting the product.
 *
 * Wiring, in src/App.tsx — dev only, so nothing of it reaches the .blapp
 * (Vite replaces import.meta.env.DEV with false in the build, and this
 * module, having no side effects, is then dropped):
 *
 *   import { HipLog, tapHipConnect } from './dev/hipLog.jsx';
 *   const DEV_CLIENT = import.meta.env.DEV ? { connect: tapHipConnect() } : undefined;
 *
 *   <BliApp … {...(DEV_CLIENT ? { clientOptions: DEV_CLIENT } : {})}>
 *     <SignedIn />
 *     <Show when={import.meta.env.DEV}><HipLog /></Show>
 *   </BliApp>
 *
 * `clientOptions.connect` is the SDK's own seam for the connection: the tap
 * wraps the real WebSocket connection and passes every line through
 * unchanged. HIP carries no credentials (the socket authenticates by the
 * session cookie), but the lines do name the house: share them with care.
 */

import { Show, createSignal } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { connectWebSocket, type HipConnection } from '@khimo/bli-app';


export interface HipLine {
  /** `out` — the app sent it; `in` — the gateway did. */
  readonly dir: 'in' | 'out';
  readonly line: string;
  /** Milliseconds since the page loaded. */
  readonly at: number;
}

/** Enough for a few minutes of a busy house; the oldest lines go first. */
export const HIP_LOG_LIMIT = 500;

/** The lines now (read at once by Copy and the tests), and the signal the panel draws from. */
let lines: readonly HipLine[] = [];
const [shownLines, setShownLines] = createSignal<readonly HipLine[]>(lines);

function record(dir: HipLine['dir'], line: string): void {
  const next = [...lines, { dir, line, at: Math.round(performance.now()) }];
  lines = next.length > HIP_LOG_LIMIT ? next.slice(next.length - HIP_LOG_LIMIT) : next;
  setShownLines(lines);
}

/** The lines so far. A page-wide store: tests clear it in beforeEach. */
export function hipLogLines(): readonly HipLine[] {
  return lines;
}

export function clearHipLog(): void {
  lines = [];
  setShownLines(lines);
}

/** The log as text, one line each: what Copy puts on the clipboard. */
export function hipLogText(of: readonly HipLine[] = lines): string {
  return of.map((l) => `${(l.at / 1000).toFixed(3)} ${l.dir === 'out' ? '>' : '<'} ${l.line}`).join('\n');
}

/**
 * A `clientOptions.connect` that records every line both ways. `connect` is
 * the real one by default; tests pass a fake.
 */
export function tapHipConnect(
  connect: (url: string) => Promise<HipConnection> = connectWebSocket,
): (url: string) => Promise<HipConnection> {
  return async (url) => {
    const inner = await connect(url);
    const readers = new Set<(line: string) => void>();
    // One reader on the real connection: each line is recorded once, however
    // many readers the client adds.
    inner.onMessage((line) => {
      record('in', line);
      for (const read of readers) read(line);
    });
    return {
      send(line) {
        record('out', line);
        inner.send(line);
      },
      onMessage(callback) { readers.add(callback); },
      onClose(callback) { inner.onClose(callback); },
      close() { inner.close(); },
    };
  };
}

// Styled inline on purpose: a stylesheet import is a side effect, and would
// keep this module (and its rules) in the build. Dev only, where no CSP applies.
const BOX: JSX.CSSProperties = {
  position: 'fixed', top: '0', left: '0', 'z-index': '2147483647', 'max-width': 'min(90vw, 760px)',
  font: '10px/1.2 ui-monospace, monospace', color: '#e8e6dc', background: 'rgba(16, 16, 16, 0.92)',
  border: '1px solid rgba(232, 230, 220, 0.2)', 'border-radius': '4px', padding: '1px',
};
// tv.css gives every button `color: inherit` and no background, so on this
// box they were light text on the browser's white default: say it here.
const BUTTON: JSX.CSSProperties = {
  font: 'inherit', color: '#e8e6dc', background: 'rgba(232, 230, 220, 0.14)', cursor: 'pointer',
  border: '1px solid rgba(232, 230, 220, 0.3)', 'border-radius': '3px', padding: '0 6px', 'margin-right': '6px',
};
const TEXT: JSX.CSSProperties = { 'max-height': '40vh', overflow: 'auto', margin: '6px 0 0', 'white-space': 'pre-wrap', 'word-break': 'break-all' };

/** The lines on screen, quiet and out of the way; open it to read. */
export function HipLog(): JSX.Element {
  const [open, setOpen] = createSignal(false);
  const [copied, setCopied] = createSignal(false);
  const copy = (): void => {
    void navigator.clipboard?.writeText(hipLogText(shownLines())).then(() => setCopied(true), () => setCopied(false));
  };
  return (
    <section class="hip-log" style={BOX} aria-label="HIP log (development)" data-open={open() ? '' : undefined}>
      <button type="button" style={BUTTON} onClick={() => setOpen((o) => !o)}>HIP log · {shownLines().length}</button>
      <Show when={open()}>
        <button type="button" style={BUTTON} onClick={copy}>{copied() ? 'Copied' : 'Copy'}</button>
        <button type="button" style={BUTTON} onClick={() => { clearHipLog(); setCopied(false); }}>Clear</button>
        {/* Text, never HTML: a line is whatever the gateway sent. */}
        <pre style={TEXT}>{hipLogText(shownLines())}</pre>
      </Show>
    </section>
  );
}
