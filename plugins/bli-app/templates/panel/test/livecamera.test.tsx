/**
 * A camera watched live: MJPEG first, for a picture at once; HLS when the
 * camera streams it and it is actually playing; snapshots if MJPEG fails.
 *
 * jsdom plays no media: HTMLMediaElement gets a paused flag that play/pause
 * drive, and the tests fire the media events a browser would. hls.js is
 * replaced by a fake that records what it was asked to do.
 */

// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Show, createSignal, flush } from 'solid-js';
import type { JSX } from '@solidjs/web';

import { cleanup, mount } from './harness.js';

import { Api } from '@khimo/bli-app-core';

import { BLANK, HANDBACK_GUARD_MS, HLS_RETRY_MS, HLS_STALL_GUARD_MS, HLS_START_GUARD_MS, LiveCamera, SESSION_PROBE_GUARD_MS, gatewaySessionAlive, type LiveCameraSource, type LiveMode } from '../src/media/LiveCamera.js';

const hls = vi.hoisted(() => ({
  supported: true,
  instances: [] as Array<{ source?: string | undefined; media?: HTMLMediaElement | undefined; destroyed: boolean; handlers: Map<string, (event: string, data: unknown) => void>; config: { xhrSetup?: (xhr: unknown, url: string) => unknown } }>,
  imported: 0,
  /** Make the next player's constructor throw, as a broken hls.js chunk would. */
  throwOnce: false,
}));

vi.mock('hls.js/light', () => {
  hls.imported += 1;
  class FakeHls {
    static isSupported = () => hls.supported;
    static Events = { ERROR: 'hlsError' };
    record = { destroyed: false, handlers: new Map(), source: undefined as string | undefined, media: undefined as HTMLMediaElement | undefined, config: {} };
    constructor(config: object) {
      if (hls.throwOnce) { hls.throwOnce = false; throw new Error('hls.js failed to start'); }
      this.record.config = config; hls.instances.push(this.record);
    }
    loadSource(url: string) { this.record.source = url; }
    attachMedia(media: HTMLMediaElement) { this.record.media = media; }
    on(event: string, handler: (event: string, data: unknown) => void) { this.record.handlers.set(event, handler); }
    destroy() { this.record.destroyed = true; }
  }
  return { default: FakeHls };
});

let nativeHls = '';
beforeEach(() => {
  hls.supported = true;
  hls.throwOnce = false;
  hls.instances.length = 0;
  nativeHls = '';
  const paused = new WeakMap<HTMLMediaElement, boolean>();
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return paused.get(this) ?? true; } });
  HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) { paused.set(this, false); return Promise.resolve(); };
  HTMLMediaElement.prototype.pause = function pause(this: HTMLMediaElement) { paused.set(this, true); };
  HTMLMediaElement.prototype.load = function load(this: HTMLMediaElement) { paused.set(this, true); };
  HTMLMediaElement.prototype.canPlayType = (type: string) => (type === 'application/vnd.apple.mpegurl' ? nativeHls : '') as CanPlayTypeResult;
  delete (HTMLVideoElement.prototype as { requestVideoFrameCallback?: unknown }).requestVideoFrameCallback;
  signIn();
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); signOut(); });

/** jsdom computes no transition: give the picture the 280 ms fade a browser would run. */
function withFade(): void {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, pseudo?: string | null) => {
    const style = real(el, pseudo);
    if (el.tagName !== 'IMG') return style;
    return new Proxy(style, {
      get: (target, key) => (key === 'transitionDuration' ? '0.28s' : key === 'transitionDelay' ? '0s'
        : Reflect.get(target, key) as unknown),
    });
  });
}

/** The gateway's readable half of the session pair: set on sign-in, emptied on sign-out. */
const signIn = () => { document.cookie = 'whoami=401,basic,,demo; path=/'; };
const signOut = () => { document.cookie = 'whoami=; path=/; max-age=0'; };

const camera = (over: Partial<LiveCameraSource> = {}): LiveCameraSource => ({
  mjpegUrl: () => '/a/webview/A/Z/CAMERA/Gate/mjpeg',
  snapshotUrl: (bust?: string | number) => `/a/webview/A/Z/CAMERA/Gate/snapshot?t=${String(bust)}`,
  hlsUrl: (o?: { substream?: boolean }) => `/hls/A/Z/CAMERA/Gate${o?.substream ? '/SUBSTREAM' : ''}/index.m3u8`,
  supportsRtsp: true,
  supportsSubstream: false,
  ...over,
});

/** The gateway refused the session: what the SDK's /ws/hip probe says after a real sign-out elsewhere. */
const refusedSession = async (): Promise<boolean> => false;

const img = () => document.querySelector('img')!;
const video = () => document.querySelector('video');
/** React's act: run, then let the microtasks run and Solid draw what they changed. */
const act = async (run: () => unknown): Promise<void> => {
  flush();
  await run();
  flush();
  await Promise.resolve(); await Promise.resolve();
  flush();
};
const settle = () => act(() => undefined);

/** Testing Library's render, the Solid way: mounted under a switch the test can turn off (unmount). */
function render(view: () => JSX.Element): { container: HTMLElement; unmount: () => void } {
  const [on, setOn] = createSignal(true);
  const container = mount(() => <Show when={on()}>{view()}</Show>);
  return { container, unmount: () => { setOn(false); flush(); } };
}

/** What a browser fires when the first frame is on screen. */
async function firstFrame(v: HTMLVideoElement): Promise<void> {
  await act(async () => {
    v.dispatchEvent(new Event('playing'));
    Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 0.04 });
    v.dispatchEvent(new Event('timeupdate'));
  });
}

describe('LiveCamera', () => {
  it('shows the MJPEG stream at once', async () => {
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    expect(img().getAttribute('src')).toBe('/a/webview/A/Z/CAMERA/Gate/mjpeg');
    expect(modes[0]).toBe('mjpeg');
  });

  it('says what is on screen on the element too, for a browser check', async () => {
    nativeHls = 'maybe';
    const { container } = render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(container.querySelector('[data-live-mode]')!.getAttribute('data-live-mode')).toBe('mjpeg');
    await firstFrame(video()!);
    expect(container.querySelector('[data-live-mode]')!.getAttribute('data-live-mode')).toBe('hls');
  });

  it('keeps its layers to itself: the box is a stacking context, so the picture never paints over the app\'s own controls', async () => {
    // Found in Chrome: the picture's z-index escaped the box and covered the
    // camera view's buttons beside it. jsdom lays nothing out, so this pins
    // the rule; the browser proof is the elementFromPoint check.
    const { container } = render(() => <LiveCamera camera={camera()} />);
    await settle();
    const box = container.querySelector<HTMLElement>('[data-live-mode]')!;
    expect(box.style.isolation).toBe('isolate');
  });

  it('a camera without RTSP never gets a video', async () => {
    render(() => <LiveCamera camera={camera({ supportsRtsp: false })} />);
    await settle();
    expect(video()).toBeNull();
    expect(hls.instances).toHaveLength(0);
  });

  it('plays HLS natively where the browser can (Safari, webOS), muted and inline, under the picture', async () => {
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    const v = video()!;
    expect(v.getAttribute('src')).toBe('/hls/A/Z/CAMERA/Gate/index.m3u8');
    expect(v.muted).toBe(true);
    expect(v.hasAttribute('playsinline')).toBe(true);
    expect(v.hasAttribute('controls')).toBe(false);
    expect(v.hasAttribute('tabindex')).toBe(false); // the remote must not land on it
    expect(hls.instances).toHaveLength(0);
    // Under the MJPEG, which is still the picture.
    expect(Number(v.style.zIndex)).toBeLessThan(Number(img().style.zIndex));
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
  });

  it('hands over at the first frame, then closes the MJPEG connection', async () => {
    nativeHls = 'maybe';
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    const v = video()!;
    await act(async () => { v.dispatchEvent(new Event('playing')); }); // playing, but no frame yet
    expect(modes).not.toContain('hls');
    await firstFrame(v);
    expect(modes.at(-1)).toBe('hls');
    await act(async () => { img()?.dispatchEvent(new Event('transitionend')); });
    // An open MJPEG never ends and holds one of the browser's few connections.
    expect(img() === null || img().getAttribute('src') === BLANK).toBe(true);
  });

  it('waits for a presented frame where requestVideoFrameCallback exists', async () => {
    nativeHls = 'maybe';
    let frame: (() => void) | undefined;
    (HTMLVideoElement.prototype as unknown as { requestVideoFrameCallback: (cb: () => void) => number }).requestVideoFrameCallback = (cb) => { frame = cb; return 1; };
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await act(async () => { video()!.dispatchEvent(new Event('playing')); });
    expect(modes).not.toContain('hls');
    await act(async () => { frame?.(); });
    expect(modes.at(-1)).toBe('hls');
  });

  it('elsewhere loads hls.js lazily, and plays the stream through it', async () => {
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(hls.instances).toHaveLength(1);
    expect(hls.instances[0]!.source).toBe('/hls/A/Z/CAMERA/Gate/index.m3u8');
    expect(hls.instances[0]!.media).toBe(video());
  });

  it('asks for the substream when told to and the camera has one', async () => {
    render(() => <LiveCamera camera={camera({ supportsSubstream: true })} substream />);
    await settle();
    expect(hls.instances[0]!.source).toMatch(/SUBSTREAM/);
  });

  it('where hls.js cannot play (no MSE, no H.264) it stays on MJPEG with no video', async () => {
    hls.supported = false;
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(video()).toBeNull();
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
  });

  it('a fatal HLS error leaves the MJPEG on screen and lets go of the stream', async () => {
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await act(async () => { hls.instances[0]!.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'manifestLoadError' }); });
    expect(hls.instances[0]!.destroyed).toBe(true);
    expect(video()).toBeNull();
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    expect(modes).not.toContain('hls');
  });

  it('a native HLS error does the same', async () => {
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await act(async () => { video()!.dispatchEvent(new Event('error')); });
    expect(video()).toBeNull();
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
  });

  it(`gives HLS up when it has shown nothing after ${HLS_START_GUARD_MS} ms`, async () => {
    vi.useFakeTimers();
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(video()).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(HLS_START_GUARD_MS); });
    expect(video()).toBeNull();
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
  });

  it('when the MJPEG fails, shows snapshots instead', async () => {
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera({ supportsRtsp: false })} onMode={(m) => modes.push(m)} />);
    await settle();
    await act(async () => { img().dispatchEvent(new Event('error')); });
    expect(img().getAttribute('src')).toMatch(/\/snapshot\?t=/);
    expect(modes.at(-1)).toBe('stills');
  });

  it('a stream that dies after the handover goes back to MJPEG', async () => {
    nativeHls = 'maybe';
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    await act(async () => { video()!.dispatchEvent(new Event('error')); });
    expect(modes.at(-1)).toBe('mjpeg');
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
  });

  it('unmounting closes everything: the MJPEG, the stream and hls.js', async () => {
    const { unmount } = render(() => <LiveCamera camera={camera()} />);
    await settle();
    const picture = img();
    const v = video()!;
    unmount();
    expect(picture.getAttribute('src')).toBe(BLANK);
    expect(v.hasAttribute('src')).toBe(false);
    expect(hls.instances[0]!.destroyed).toBe(true);
  });

  // React's StrictMode cases (refs and effects detached and reattached on mount) have no Solid counterpart: a
  // component runs once. What they protected is kept: the picture is not blanked on mount.
  it('mounted, the MJPEG shows and is not blanked by its own close-on-leave', async () => {
    render(() => <LiveCamera camera={camera({ supportsRtsp: false })} />);
    await settle();
    expect(img().getAttribute('src')).toBe('/a/webview/A/Z/CAMERA/Gate/mjpeg');
  });

  it('the handover closes the MJPEG', async () => {
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    const picture = img();
    expect(picture.getAttribute('src')).toMatch(/mjpeg$/);
    await firstFrame(video()!);
    expect(picture.getAttribute('src')).toBe(BLANK);
  });

  it('unmounting while a snapshot refresh is pending leaves no timer behind', async () => {
    vi.useFakeTimers();
    const { unmount } = render(() => <LiveCamera camera={camera({ supportsRtsp: false })} />);
    await settle();
    await act(async () => { img().dispatchEvent(new Event('error')); });
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an unmount before hls.js has loaded starts nothing afterwards', async () => {
    const { unmount } = render(() => <LiveCamera camera={camera()} />);
    unmount();
    await settle();
    expect(hls.instances.every((i) => i.destroyed)).toBe(true);
  });

  // --- the session: never a /hls/ request that could earn a credential dialog
  // mediamtx (behind /hls/) answers a request with NO session cookie with
  // 401 + WWW-Authenticate: Basic, and the browser answers that with its own
  // dialog. The readable whoami cookie lives and dies with the session one.

  it('starts no HLS without a session: no video, no hls.js, the MJPEG stays', async () => {
    signOut();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(video()).toBeNull();
    expect(hls.instances).toHaveLength(0);
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
  });

  it('once signed out, hls.js sends no further request, and HLS is given up', async () => {
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    const setup = hls.instances[0]!.config.xhrSetup!;
    expect(() => setup({}, '/hls/A/Z/CAMERA/Gate/index.m3u8')).not.toThrow();
    signOut();
    await act(async () => { expect(() => setup({}, '/hls/A/Z/CAMERA/Gate/seg1.ts')).toThrow(); });
    expect(video()).toBeNull();
    expect(hls.instances[0]!.destroyed).toBe(true);
  });

  it('a 403 from /hls/ gives HLS up at once, without waiting for hls.js to retry, and asks nothing', async () => {
    const sessionAlive = vi.fn(async () => true);
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    const player = hls.instances.at(-1)!;
    await act(async () => { player.handlers.get('hlsError')?.('hlsError', { fatal: false, details: 'levelLoadError', response: { code: 403, text: '' } }); });
    expect(player.destroyed).toBe(true);
    expect(video()).toBeNull();
    expect(sessionAlive).not.toHaveBeenCalled();
  });

  // mediamtx 1.21.1+ also answers 401 to an HLS session it has forgotten (30 s
  // unused, or 30 s after its muxer closed), while the gateway session is
  // fine. Only the gateway session says which: the SDK's /ws/hip probe, which
  // answers X-Basic and so can never raise the credential dialog.

  it('a 401 while the gateway session is refused stops HLS for good', async () => {
    vi.useFakeTimers();
    const sessionAlive = vi.fn(async () => false);
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    const player = hls.instances.at(-1)!;
    await act(async () => { player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code: 401, text: '' } }); });
    await settle();
    expect(sessionAlive).toHaveBeenCalledTimes(1);
    expect(player.destroyed).toBe(true);
    expect(video()).toBeNull();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS.reduce((a, b) => a + b, 0) * 2); });
    await settle();
    expect(hls.instances).toHaveLength(1);
  });

  it('a 401 once signed out stops at once, and probes nothing', async () => {
    const sessionAlive = vi.fn(async () => true);
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    const player = hls.instances.at(-1)!;
    signOut();
    await act(async () => { player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code: 401, text: '' } }); });
    expect(sessionAlive).not.toHaveBeenCalled();
    expect(player.destroyed).toBe(true);
  });

  it('a 401 while the gateway session is fine is a lapsed HLS session: handed back covered, then HLS again from index.m3u8', async () => {
    vi.useFakeTimers();
    const modes: LiveMode[] = [];
    const sessionAlive = vi.fn(async () => true);
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    expect(modes.at(-1)).toBe('hls');
    const player = hls.instances[0]!;
    await act(async () => { player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code: 401, text: '' } }); });
    await settle();
    expect(sessionAlive).toHaveBeenCalledTimes(1);
    // Covered: the picture over the video, which keeps its last frame.
    expect(modes.at(-1)).toBe('mjpeg');
    expect(video()).not.toBeNull();
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
    expect(player.destroyed).toBe(true);
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(hls.instances).toHaveLength(2);
    // A fresh start asks index.m3u8, for which mediamtx makes a new session.
    expect(hls.instances[1]!.source).toBe('/hls/A/Z/CAMERA/Gate/index.m3u8');
    await firstFrame(video()!);
    expect(modes.at(-1)).toBe('hls');
  });

  it('while the probe is out, further errors from the same player decide nothing', async () => {
    vi.useFakeTimers();
    let answer: (alive: boolean) => void = () => undefined;
    const sessionAlive = vi.fn(() => new Promise<boolean>((resolve) => { answer = resolve; }));
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    const player = hls.instances[0]!;
    const error = (code: number) => act(async () => { player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code, text: '' } }); });
    await error(401);
    await error(401);
    await error(500);
    expect(sessionAlive).toHaveBeenCalledTimes(1);
    expect(player.destroyed).toBe(false);
    await act(async () => { answer(false); });
    await settle();
    expect(player.destroyed).toBe(true);
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS.reduce((a, b) => a + b, 0) * 2); });
    expect(hls.instances).toHaveLength(1);
  });

  // A probe that cannot answer — it failed, or it never came back — has not
  // said the session is gone: a network blip during a 401 is not a sign-out.
  // Only a probe that answers "refused" ends HLS; anything less is retried.

  const unauthorizedOn = (player: (typeof hls.instances)[number]) => act(async () => {
    player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code: 401, text: '' } });
  });

  it('a 401 whose probe fails (the network, not the gateway) is retried, not a sign-out', async () => {
    vi.useFakeTimers();
    const sessionAlive = vi.fn(async (): Promise<boolean> => { throw new Error('network'); });
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    await unauthorizedOn(hls.instances[0]!);
    await settle();
    expect(sessionAlive).toHaveBeenCalledTimes(1);
    expect(hls.instances[0]!.destroyed).toBe(true);
    expect(video()).toBeNull();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(hls.instances).toHaveLength(2);
    expect(hls.instances[1]!.source).toBe('/hls/A/Z/CAMERA/Gate/index.m3u8');
  });

  it(`a 401 whose probe has not answered in ${SESSION_PROBE_GUARD_MS} ms is retried, and its late answer decides nothing`, async () => {
    vi.useFakeTimers();
    let answer: (alive: boolean) => void = () => undefined;
    const sessionAlive = vi.fn(() => new Promise<boolean>((resolve) => { answer = resolve; }));
    render(() => <LiveCamera camera={camera()} sessionAlive={sessionAlive} />);
    await settle();
    await unauthorizedOn(hls.instances[0]!);
    await act(async () => { vi.advanceTimersByTime(SESSION_PROBE_GUARD_MS - 1); });
    expect(hls.instances[0]!.destroyed).toBe(false);
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(hls.instances[0]!.destroyed).toBe(true);
    await act(async () => { answer(false); });
    await settle();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(hls.instances).toHaveLength(2);
  });

  it('a probe that answers leaves no guard behind', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} sessionAlive={refusedSession} />);
    await settle();
    await unauthorizedOn(hls.instances[0]!);
    await settle();
    expect(vi.getTimerCount()).toBe(0);
  });

  describe('gatewaySessionAlive, the default probe', () => {
    it('alive when the /ws/hip handshake opens, and asks nothing else', async () => {
      vi.spyOn(Api.prototype, 'probeSession').mockResolvedValue(true);
      const fetch = vi.spyOn(globalThis, 'fetch');
      await expect(gatewaySessionAlive()).resolves.toBe(true);
      expect(fetch).not.toHaveBeenCalled();
    });

    it('refused when the handshake fails while the gateway answers HTTP: the gateway said no', async () => {
      vi.spyOn(Api.prototype, 'probeSession').mockResolvedValue(false);
      const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 401 }));
      await expect(gatewaySessionAlive()).resolves.toBe(false);
      // Asked with cookies omitted: a 401 then can never raise the credential dialog.
      expect(fetch).toHaveBeenCalledWith('/blgwpservices.json', expect.objectContaining({ method: 'HEAD', credentials: 'omit' }));
    });

    it('cannot say when the gateway does not answer at all: a failed handshake there is the network', async () => {
      vi.spyOn(Api.prototype, 'probeSession').mockResolvedValue(false);
      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
      await expect(gatewaySessionAlive()).rejects.toThrow();
    });
  });

  // --- after the handover: the MJPEG is closed, so a dead stream must bring it back

  it('a stream that ends after the handover goes back to MJPEG', async () => {
    nativeHls = 'maybe';
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    await act(async () => { video()!.dispatchEvent(new Event('ended')); });
    expect(modes.at(-1)).toBe('mjpeg');
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
  });

  it(`a stall that does not resume within ${HLS_STALL_GUARD_MS} ms goes back to MJPEG`, async () => {
    vi.useFakeTimers();
    nativeHls = 'maybe';
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    await act(async () => { video()!.dispatchEvent(new Event('waiting')); });
    await act(async () => { vi.advanceTimersByTime(HLS_STALL_GUARD_MS - 1); });
    expect(modes.at(-1)).toBe('hls');
    await act(async () => { vi.advanceTimersByTime(1); });
    expect(modes.at(-1)).toBe('mjpeg');
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
  });

  it(`before the first frame a slow start is the start guard's (${HLS_START_GUARD_MS} ms), not the stall guard's`, async () => {
    // play() with nothing buffered yet fires 'waiting': that is a stream
    // starting, not one that stalled, and it has the start guard's time.
    vi.useFakeTimers();
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    const v = video()!;
    await act(async () => { v.dispatchEvent(new Event('waiting')); });
    await act(async () => { vi.advanceTimersByTime(HLS_STALL_GUARD_MS + 1); });
    expect(video()).not.toBeNull();
    await firstFrame(v);
    expect(video()).not.toBeNull();
  });

  it('a stall that resumes keeps the video', async () => {
    vi.useFakeTimers();
    nativeHls = 'maybe';
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    const v = video()!;
    await firstFrame(v);
    await act(async () => { v.dispatchEvent(new Event('stalled')); });
    await act(async () => { vi.advanceTimersByTime(HLS_STALL_GUARD_MS / 2); });
    await act(async () => {
      Object.defineProperty(v, 'currentTime', { configurable: true, get: () => 3 });
      v.dispatchEvent(new Event('timeupdate'));
    });
    await act(async () => { vi.advanceTimersByTime(HLS_STALL_GUARD_MS); });
    expect(modes.at(-1)).toBe('hls');
    expect(video()).not.toBeNull();
  });

  // --- a failed HLS is not final: mediamtx closes a muxer (the camera
  // reconnects, the path is reloaded) and answers its playlist 500, then
  // makes a new one on the next request — whose sequence numbers start again,
  // so hls.js's next _HLS_msn earns a 400 it never retries.

  const live = () => hls.instances.filter((i) => !i.destroyed);
  const fail = (player: (typeof hls.instances)[number], code = 500) => act(async () => {
    player.handlers.get('hlsError')?.('hlsError', { fatal: true, details: 'levelLoadError', response: { code, text: '' } });
  });

  it('a 500 mid-play hands back to the MJPEG over the last frame, then retries HLS and hands over again', async () => {
    vi.useFakeTimers();
    const modes: LiveMode[] = [];
    render(() => <LiveCamera camera={camera()} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    expect(modes.at(-1)).toBe('hls');
    expect(img() === null || img().getAttribute('src') === BLANK).toBe(true); // the MJPEG closed
    await fail(hls.instances[0]!);
    // Handed back the way it was handed over: the picture over the video,
    // which keeps its last frame until the picture has one of its own.
    expect(modes.at(-1)).toBe('mjpeg');
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    expect(video()).not.toBeNull();
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
    expect(live()).toHaveLength(0);
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]! - 1); });
    expect(hls.instances).toHaveLength(1);
    await act(async () => { vi.advanceTimersByTime(1); });
    await settle();
    expect(hls.instances).toHaveLength(2);
    expect(live()).toHaveLength(1);
    await firstFrame(video()!);
    expect(modes.at(-1)).toBe('hls');
    expect(img() === null || img().getAttribute('src') === BLANK).toBe(true);
  });

  it('hands back even when the picture never reports its first frame', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await firstFrame(video()!);
    await fail(hls.instances[0]!);
    expect(video()).not.toBeNull();
    await act(async () => { vi.advanceTimersByTime(HANDBACK_GUARD_MS); });
    expect(video()).toBeNull();
    expect(live()).toHaveLength(0);
  });

  it(`retries with a backoff (${HLS_RETRY_MS.join(', ')} ms, then the last again), one player at a time`, async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    const waits = [...HLS_RETRY_MS, HLS_RETRY_MS.at(-1)!];
    for (const [n, wait] of waits.entries()) {
      await fail(hls.instances[n]!); // before any frame: the MJPEG is still on screen
      expect(video()).toBeNull();
      await act(async () => { vi.advanceTimersByTime(wait - 1); });
      expect(hls.instances).toHaveLength(n + 1);
      await act(async () => { vi.advanceTimersByTime(1); });
      await settle();
      expect(hls.instances).toHaveLength(n + 2);
      expect(live()).toHaveLength(1);
    }
  });

  it('a stream that starts again after a retry starts the backoff over', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await fail(hls.instances[0]!);
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    await fail(hls.instances[1]!);
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[1]!); });
    await settle();
    await firstFrame(video()!);
    await fail(hls.instances[2]!);
    await act(async () => { img().dispatchEvent(new Event('load')); });
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(hls.instances).toHaveLength(4);
  });

  it('a start that times out is retried too', async () => {
    vi.useFakeTimers();
    nativeHls = 'maybe';
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await act(async () => { vi.advanceTimersByTime(HLS_START_GUARD_MS); });
    expect(video()).toBeNull();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    expect(video()!.getAttribute('src')).toBe('/hls/A/Z/CAMERA/Gate/index.m3u8');
  });

  it('never retries what a retry cannot fix: a refused session, or a browser that cannot play HLS', async () => {
    vi.useFakeTimers();
    for (const code of [401, 403]) {
      render(() => <LiveCamera camera={camera()} sessionAlive={refusedSession} />);
      await settle();
      await fail(hls.instances.at(-1)!, code);
      await settle();
      expect(vi.getTimerCount()).toBe(0);
      cleanup();
    }
    hls.supported = false;
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hls.js failing to start (a throw, a chunk that did not load) is retried, not final', async () => {
    vi.useFakeTimers();
    hls.throwOnce = true;
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(hls.instances).toHaveLength(0);
    expect(video()).toBeNull();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(live()).toHaveLength(1);
  });

  it('a 401 after the handover, the gateway session refused, hands back covered too, and is not retried', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} sessionAlive={refusedSession} />);
    await settle();
    await firstFrame(video()!);
    await fail(hls.instances[0]!, 401);
    await settle();
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    expect(video()).not.toBeNull(); // the last frame, until the picture has one
    await act(async () => { img().dispatchEvent(new Event('load')); });
    expect(video()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('another stream while handed over (the substream) hands back covered, then starts the new one at once', async () => {
    vi.useFakeTimers();
    const cam = camera({ supportsSubstream: true });
    const modes: LiveMode[] = [];
    const [substream, setSubstream] = createSignal(false);
    render(() => <LiveCamera camera={cam} substream={substream()} onMode={(m) => modes.push(m)} />);
    await settle();
    await firstFrame(video()!);
    setSubstream(true);
    await settle();
    expect(modes.at(-1)).toBe('mjpeg');
    expect(img().getAttribute('src')).toMatch(/mjpeg$/);
    expect(video()).not.toBeNull();
    expect(hls.instances.at(-1)!.source).not.toMatch(/SUBSTREAM/); // the old one, frozen under the picture
    await act(async () => { img().dispatchEvent(new Event('load')); });
    await settle();
    expect(live()).toHaveLength(1);
    expect(live()[0]!.source).toMatch(/SUBSTREAM/);
  });

  it('a retry due after a sign-out starts nothing', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await fail(hls.instances[0]!);
    signOut();
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(hls.instances).toHaveLength(1);
    expect(video()).toBeNull();
  });

  it('unmounting clears every timer: a pending retry, a hand-back under way', async () => {
    vi.useFakeTimers();
    const first = render(() => <LiveCamera camera={camera()} />);
    await settle();
    await fail(hls.instances[0]!);
    expect(vi.getTimerCount()).toBe(1); // the retry
    first.unmount();
    expect(vi.getTimerCount()).toBe(0);
    const second = render(() => <LiveCamera camera={camera()} />);
    await settle();
    await firstFrame(video()!);
    await fail(hls.instances.at(-1)!);
    second.unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(live()).toHaveLength(0);
  });

  it('a retry still hands over, with one player and one picture', async () => {
    vi.useFakeTimers();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    expect(live()).toHaveLength(1);
    await firstFrame(video()!);
    await fail(live()[0]!);
    expect(document.querySelectorAll('img')).toHaveLength(1);
    await act(async () => { img().dispatchEvent(new Event('load')); });
    await act(async () => { vi.advanceTimersByTime(HLS_RETRY_MS[0]!); });
    await settle();
    expect(live()).toHaveLength(1);
    await firstFrame(video()!);
    expect(img() === null || img().getAttribute('src') === BLANK).toBe(true);
  });

  // --- closing the MJPEG after the fade, whatever the fade does

  it('closes the MJPEG when the fade is cancelled', async () => {
    nativeHls = 'maybe';
    withFade();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await firstFrame(video()!);
    const picture = img();
    await act(async () => { picture.dispatchEvent(new Event('transitioncancel')); });
    expect(picture.getAttribute('src')).toBe(BLANK);
  });

  it('closes the MJPEG at once when the picture is not rendered (no transition will run)', async () => {
    nativeHls = 'maybe';
    withFade();
    render(() => <div style={{ display: 'none' }}><LiveCamera camera={camera()} /></div>);
    await settle();
    const picture = img();
    await firstFrame(video()!);
    expect(picture.getAttribute('src')).toBe(BLANK);
  });

  it('closes the MJPEG even when the fade never reports its end (a background tab runs no transitions)', async () => {
    vi.useFakeTimers();
    nativeHls = 'maybe';
    withFade();
    render(() => <LiveCamera camera={camera()} />);
    await settle();
    await firstFrame(video()!);
    const picture = img();
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(picture.getAttribute('src')).toMatch(/mjpeg$/); // still fading
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(picture.getAttribute('src')).toBe(BLANK);
  });

  it('draws no inline style Chrome 68 drops (no inset)', async () => {
    const { container } = render(() => <LiveCamera camera={camera()} />);
    await settle();
    for (const el of Array.from(container.querySelectorAll<HTMLElement>('[style]'))) {
      expect(el.getAttribute('style')).not.toMatch(/(^|;)\s*inset\s*:/);
    }
  });
});
