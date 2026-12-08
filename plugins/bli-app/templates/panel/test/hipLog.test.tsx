/**
 * The dev HIP log: what the app sent and what came back, without DevTools.
 *
 * The tap must pass every line through unchanged, in both directions, and
 * record each once; the log is drawn as text, never as HTML.
 */

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flush } from 'solid-js';

import { cleanup, fireEvent, mount, screen } from './harness.js';

const render = (view: () => ReturnType<typeof HipLog>) => ({ container: mount(view) });
import type { CloseReason, HipConnection } from '@khimo/bli-app';

import { HIP_LOG_LIMIT, HipLog, clearHipLog, hipLogLines, hipLogText, tapHipConnect } from '../src/dev/hipLog.js';

/** A connection that keeps what was sent and lets the test deliver lines. */
function fake() {
  const sent: string[] = [];
  let deliver: (line: string) => void = () => undefined;
  let closed: (reason: CloseReason) => void = () => undefined;
  const connection: HipConnection = {
    send: (line) => { sent.push(line); },
    onMessage: (callback) => { deliver = callback; },
    onClose: (callback) => { closed = callback; },
    close: () => closed({ kind: 'client' }),
  };
  return { connection, sent, deliver: (line: string) => deliver(line), urls: [] as string[] };
}

// The log is page-wide: one test's lines must not show in the next.
beforeEach(() => clearHipLog());
afterEach(cleanup);

describe('the HIP log tap', () => {
  it('passes every line through unchanged, both ways, and records each once', async () => {
    const wire = fake();
    const connect = tapHipConnect(async (url) => { wire.urls.push(url); return wire.connection; });
    const tapped = await connect('ws://gw/ws/hip');
    const heard: string[] = [];
    const heardToo: string[] = [];
    tapped.onMessage((line) => heard.push(line));
    tapped.onMessage((line) => heardToo.push(line));

    tapped.send('c Living/Main/RENDERER/Beosound/ADD_ITEM?ID=1&PROVIDER_TYPE=deezer&TYPE=track&PLAY_NOW=true&ART=&DETAILS=');
    wire.deliver('e OK c Living/Main/RENDERER/Beosound/ADD_ITEM 1');

    expect(wire.urls).toEqual(['ws://gw/ws/hip']);
    expect(wire.sent).toEqual(['c Living/Main/RENDERER/Beosound/ADD_ITEM?ID=1&PROVIDER_TYPE=deezer&TYPE=track&PLAY_NOW=true&ART=&DETAILS=']);
    expect(heard).toEqual(['e OK c Living/Main/RENDERER/Beosound/ADD_ITEM 1']);
    expect(heardToo).toEqual(heard);
    expect(hipLogLines().map((l) => [l.dir, l.line])).toEqual([
      ['out', 'c Living/Main/RENDERER/Beosound/ADD_ITEM?ID=1&PROVIDER_TYPE=deezer&TYPE=track&PLAY_NOW=true&ART=&DETAILS='],
      ['in', 'e OK c Living/Main/RENDERER/Beosound/ADD_ITEM 1'],
    ]);
  });

  it('closes the real connection, and hands its close on', async () => {
    const wire = fake();
    const tapped = await tapHipConnect(async () => wire.connection)('ws://gw/ws/hip');
    const reasons: CloseReason[] = [];
    tapped.onClose((reason) => reasons.push(reason));
    tapped.close();
    expect(reasons).toEqual([{ kind: 'client' }]);
  });

  it('keeps the newest lines only', async () => {
    const wire = fake();
    const tapped = await tapHipConnect(async () => wire.connection)('ws://gw/ws/hip');
    for (let i = 0; i < HIP_LOG_LIMIT + 10; i++) wire.deliver(`s line ${i}`);
    const kept = hipLogLines();
    expect(kept).toHaveLength(HIP_LOG_LIMIT);
    expect(kept[0]?.line).toBe('s line 10');
    expect(kept[kept.length - 1]?.line).toBe(`s line ${HIP_LOG_LIMIT + 9}`);
    void tapped;
  });

  it('writes each line with its direction', async () => {
    const wire = fake();
    const tapped = await tapHipConnect(async () => wire.connection)('ws://gw/ws/hip');
    tapped.send('q */*/RENDERER/*');
    wire.deliver('e OK q */*/RENDERER/* 3');
    expect(hipLogText()).toMatch(/^\d+\.\d{3} > q \*\/\*\/RENDERER\/\*\n\d+\.\d{3} < e OK q \*\/\*\/RENDERER\/\* 3$/);
  });
});

describe('<HipLog /> position', () => {
  it('sits in the top-left corner, clear of the bottom bars (the zone bar, Now playing’s tabs)', () => {
    render(() => <HipLog />);
    const box = screen.getByLabelText(/HIP log/).closest('section') as HTMLElement;
    expect(box.style.top).not.toBe('');
    expect(box.style.left).not.toBe('');
    expect(box.style.bottom).toBe('');
    expect(box.style.right).toBe('');
  });
});

describe('<HipLog />', () => {
  it('draws its buttons itself: the app stylesheet gives buttons light text and no background (a blank white box)', () => {
    render(() => <HipLog />);
    fireEvent.click(screen.getByRole('button', { name: /HIP log/ }));
    for (const b of screen.getAllByRole('button')) {
      expect(b.style.background).not.toBe('');
      expect(b.style.color).not.toBe('');
    }
    expect(screen.getAllByRole('button')).toHaveLength(3);
  });

  it('shows the lines as text, never as HTML, and updates as they arrive', async () => {
    const wire = fake();
    const tapped = await tapHipConnect(async () => wire.connection)('ws://gw/ws/hip');
    const { container } = render(() => <HipLog />);
    fireEvent.click(screen.getByRole('button', { name: /HIP log · 0/ }));
    wire.deliver('s Living/Main/RENDERER/Beosound/NOW_PLAYING=<img src=x onerror=alert(1)>');
    flush(); // the line arrived in its own task: Solid draws it at that task's flush
    expect(screen.getByRole('button', { name: /HIP log · 1/ })).toBeTruthy();
    expect(container.querySelector('pre')?.textContent).toContain('NOW_PLAYING=<img src=x onerror=alert(1)>');
    expect(container.querySelector('img')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(container.querySelector('pre')?.textContent).toBe('');
    void tapped;
  });
});
