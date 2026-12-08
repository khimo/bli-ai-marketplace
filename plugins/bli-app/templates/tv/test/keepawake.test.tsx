/**
 * Keeping the TV awake. LG's rule (webOS TV developer guide, "Screen Saver",
 * and the FAQ on full-screen video): the screen saver starts after a while
 * without a key press, except while a video plays FULL SCREEN — covering 100%
 * of the viewport at 0,0, with no transform, border or opacity on it. A hidden
 * 1×1 clip does not count. So the clip fills the viewport, behind the app.
 */

// @vitest-environment jsdom

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createSignal, flush, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createKeepAwake, KEEP_AWAKE_CLIP, KEEP_AWAKE_CLIP_WEBM } from '../src/tv/keepAwake.js';
import { LiveCamera, type LiveCameraSource } from '../src/media/LiveCamera.jsx';
import { cleanup, mount, settle } from './harness.jsx';

/** jsdom has no media playback: give HTMLMediaElement a paused flag that play/pause drive. */
beforeEach(() => {
  const paused = new WeakMap<HTMLMediaElement, boolean>();
  Object.defineProperty(HTMLMediaElement.prototype, 'paused', { configurable: true, get() { return paused.get(this) ?? true; } });
  Object.defineProperty(HTMLMediaElement.prototype, 'ended', { configurable: true, get: () => false });
  HTMLMediaElement.prototype.play = function play(this: HTMLMediaElement) {
    paused.set(this, false);
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  };
  HTMLMediaElement.prototype.pause = function pause(this: HTMLMediaElement) {
    paused.set(this, true);
    this.dispatchEvent(new Event('pause'));
  };
  HTMLMediaElement.prototype.load = function load(this: HTMLMediaElement) {
    paused.set(this, true);
  };
  // A TV decodes H.264; jsdom answers '' to everything.
  HTMLMediaElement.prototype.canPlayType = (type: string) => (type.startsWith('video/mp4') ? 'probably' : '');
});
afterEach(() => { cleanup(); document.cookie = 'whoami=; path=/; max-age=0'; });

/** The app's root: the keep-awake for as long as it is on screen, switched by `active`. */
function App(props: { active?: boolean; children?: JSX.Element }): JSX.Element {
  createKeepAwake(() => props.active ?? true);
  return <div>{props.children}</div>;
}

/**
 * The app, mounted under a switch the test can turn off: unmounting disposes
 * the root and leaves the page as it is, so a clip left behind would show.
 * (`cleanup` empties the whole body, which would hide exactly that.)
 */
function render(view: () => JSX.Element): { unmount: () => void } {
  const [on, setOn] = createSignal(true);
  mount(() => <Show when={on()}>{view()}</Show>);
  return { unmount: () => { setOn(false); flush(); } };
}

const here = import.meta.dirname;

const clip = () => document.querySelector<HTMLVideoElement>('video[data-keep-awake]');

/** jsdom lays nothing out: give a video the box it would have on screen. */
function box(video: HTMLVideoElement, rect: { left: number; top: number; width: number; height: number }): void {
  video.getBoundingClientRect = () => ({
    ...rect, x: rect.left, y: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height, toJSON: () => rect,
  }) as DOMRect;
}
const FULL = { left: 0, top: 0, width: 1024, height: 768 }; // jsdom's window.innerWidth × innerHeight
const TILE = { left: 40, top: 40, width: 480, height: 270 };

describe('keeping the TV awake', () => {
  it('plays a muted, looping clip when nothing else plays', async () => {
    render(() => <App />);
    await settle();
    const video = clip()!;
    expect(video).toBeTruthy();
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.getAttribute('aria-hidden')).toBe('true');
    expect(video.tabIndex).toBe(-1);
    expect(video.getAttribute('src')).toBe(KEEP_AWAKE_CLIP);
    expect(video.paused).toBe(false);
  });

  it('fills the viewport at 0,0 — the only video webOS counts — behind the app and out of its way', async () => {
    render(() => <App />);
    await settle();
    const s = clip()!.style;
    expect([s.position, s.top, s.left, s.width, s.height]).toEqual(['fixed', '0px', '0px', '100%', '100%']);
    expect(s.zIndex).toBe('-1');          // under body and #root, which paint the app's background over it
    expect(s.pointerEvents).toBe('none'); // the Magic Remote's pointer never lands on it
    // LG: transform, border or opacity on the video "may result in launching Screensaver".
    expect(s.opacity).toBe('');
    expect(s.transform).toBe('');
    expect(s.border).toBe('');
  });

  it('a video of the app itself playing full screen takes over: the clip stops and lets go of the decoder', async () => {
    render(() => <App><video data-testid="own" /></App>);
    await settle();
    const own = document.querySelector<HTMLVideoElement>('[data-testid="own"]')!;
    box(own, FULL);
    await own.play();
    await settle();
    expect(clip()!.paused).toBe(true);
    expect(clip()!.hasAttribute('src')).toBe(false); // a TV has few decoders; a paused clip still holds one
    own.pause();
    await settle();
    expect(clip()!.paused).toBe(false);
    expect(clip()!.getAttribute('src')).toBe(KEEP_AWAKE_CLIP);
  });

  it('a live camera playing HLS full screen takes over too: the clip lets go', async () => {
    // webOS plays HLS natively; the camera view's LiveCamera is a plain <video>.
    // Signed in, as the app is: LiveCamera asks /hls/ for nothing without a session.
    document.cookie = 'whoami=401,basic,,demo; path=/';
    HTMLMediaElement.prototype.canPlayType = (type: string) =>
      (type.startsWith('video/mp4') || type === 'application/vnd.apple.mpegurl' ? 'probably' : '');
    const camera: LiveCameraSource = {
      mjpegUrl: () => '/a/webview/A/Z/CAMERA/Gate/mjpeg', snapshotUrl: () => '/s', hlsUrl: () => '/hls/A/Z/CAMERA/Gate/index.m3u8',
      supportsRtsp: true, supportsSubstream: false,
    };
    render(() => <App><LiveCamera camera={camera} /></App>);
    await settle();
    const live = document.querySelector<HTMLVideoElement>('video:not([data-keep-awake])')!;
    box(live, FULL);
    live.dispatchEvent(new Event('playing'));
    await settle();
    expect(clip()!.paused).toBe(true);
    expect(clip()!.hasAttribute('src')).toBe(false);
  });

  it('a live camera in a tile does not: the clip keeps playing', async () => {
    document.cookie = 'whoami=401,basic,,demo; path=/';
    HTMLMediaElement.prototype.canPlayType = (type: string) =>
      (type.startsWith('video/mp4') || type === 'application/vnd.apple.mpegurl' ? 'probably' : '');
    const camera: LiveCameraSource = {
      mjpegUrl: () => '/m', snapshotUrl: () => '/s', hlsUrl: () => '/hls/x/index.m3u8', supportsRtsp: true, supportsSubstream: false,
    };
    render(() => <App><LiveCamera camera={camera} /></App>);
    await settle();
    const live = document.querySelector<HTMLVideoElement>('video:not([data-keep-awake])')!;
    box(live, TILE);
    live.dispatchEvent(new Event('playing'));
    await settle();
    expect(clip()!.paused).toBe(false);
  });

  it('a video playing in a tile does not hold the screen saver off, so the clip keeps playing', async () => {
    render(() => <App><video data-testid="own" /></App>);
    await settle();
    const own = document.querySelector<HTMLVideoElement>('[data-testid="own"]')!;
    box(own, TILE);
    await own.play();
    await settle();
    expect(clip()!.paused).toBe(false);
  });

  it('resumes when the full-screen video is taken off screen', async () => {
    const [own, setOwn] = createSignal(true);
    render(() => <App><Show when={own()}><video data-testid="own" /></Show></App>);
    await settle();
    const video = document.querySelector<HTMLVideoElement>('[data-testid="own"]')!;
    box(video, FULL);
    await video.play();
    await settle();
    expect(clip()!.paused).toBe(true);
    setOwn(false);
    flush();
    await settle();
    expect(document.querySelector('[data-testid="own"]')).toBeNull();
    expect(clip()!.paused).toBe(false);
  });

  it('is gone when switched off, and when the app unmounts', async () => {
    const [active, setActive] = createSignal(true);
    const { unmount } = render(() => <App active={active()} />);
    await settle();
    setActive(false);
    flush();
    await settle();
    expect(clip()).toBeNull();
    setActive(true);
    flush();
    await settle();
    expect(clip()).toBeTruthy();
    unmount();
    expect(clip()).toBeNull();
  });

  it('H.264 where the browser plays it (every TV); VP8 WebM where it does not (an open-source Chromium)', async () => {
    render(() => <App />);
    await settle();
    expect(clip()!.getAttribute('src')).toBe(KEEP_AWAKE_CLIP);
    cleanup();
    HTMLMediaElement.prototype.canPlayType = () => '';
    render(() => <App />);
    await settle();
    expect(clip()!.getAttribute('src')).toBe(KEEP_AWAKE_CLIP_WEBM);
  });

  it('the clip is served from the app itself, as the media-src policy requires', () => {
    // data: is not in media-src. The clips are imported (?url), so the build
    // names them by their content, and vite.config.ts keeps media out of
    // inlining — a 2 kB clip would otherwise become a data: URI.
    expect(KEEP_AWAKE_CLIP).not.toMatch(/^data:/);
    expect(KEEP_AWAKE_CLIP).toMatch(/keepawake(-[\w-]+)?\.mp4$/);
    expect(KEEP_AWAKE_CLIP_WEBM).not.toMatch(/^data:/);
    expect(KEEP_AWAKE_CLIP_WEBM).toMatch(/keepawake(-[\w-]+)?\.webm$/);
  });

  it('the clips are imported, never addressed by a fixed name: the gateway caches an app\'s files for ten years', () => {
    // A file under a fixed name (public/, `${BASE_URL}keepawake.mp4`) keeps the
    // copy a TV loaded first for as long as its URL stays the same: a new clip
    // would never reach a TV that had the old one.
    const source = readFileSync(path.join(here, '..', 'src', 'tv', 'keepAwake.ts'), 'utf8');
    expect(source).toMatch(/from '\.\/keepawake\.mp4\?url'/);
    expect(source).toMatch(/from '\.\/keepawake\.webm\?url'/);
    expect(source).not.toMatch(/BASE_URL/);
    expect(existsSync(path.join(here, '..', 'public', 'keepawake.mp4'))).toBe(false);
    expect(existsSync(path.join(here, '..', 'public', 'keepawake.webm'))).toBe(false);
  });

  it('the clip is at least 64×64: an LG webOS 5 TV never plays a 16×16 one', () => {
    // Measured one clip at a time: every 16×16 clip failed to play (5 or 30 fps,
    // with or without audio), every one from 64×64 up played. Size is what matters.
    for (const name of ['keepawake.mp4', 'keepawake.webm']) {
      const { width, height } = frameSize(readFileSync(path.join(here, '..', 'src', 'tv', name)));
      expect(Math.min(width, height), name).toBeGreaterThanOrEqual(64);
    }
  });

  it('media stays out of inlining in vite.config.ts, so an imported clip is a file and never a data: URI', () => {
    const vite = readFileSync(path.join(here, '..', 'vite.config.ts'), 'utf8');
    expect(vite).toMatch(/assetsInlineLimit:/);
    expect(vite).toMatch(/mp4/);
    expect(vite).toMatch(/webm/);
  });
});

/**
 * The picture size of an MP4 (the `tkhd` box: width and height, 16.16 fixed
 * point, are its last eight bytes) or a WebM (PixelWidth 0xB0 followed by
 * PixelHeight 0xBA, each with a one- or two-byte value).
 */
function frameSize(bytes: Buffer): { width: number; height: number } {
  const tkhd = bytes.indexOf('tkhd');
  if (tkhd > 0) {
    const end = tkhd - 4 + bytes.readUInt32BE(tkhd - 4);
    return { width: bytes.readUInt32BE(end - 8) >>> 16, height: bytes.readUInt32BE(end - 4) >>> 16 };
  }
  /** An unsigned EBML element `id` at `at` with a one- or two-byte value: [value, next offset]. */
  const uint = (at: number, id: number): [number, number] | undefined => {
    if (bytes[at] !== id) return undefined;
    if (bytes[at + 1] === 0x81) return [bytes[at + 2]!, at + 3];
    if (bytes[at + 1] === 0x82) return [bytes.readUInt16BE(at + 2), at + 4];
    return undefined;
  };
  for (let at = 0; at < bytes.length - 8; at++) {
    const width = uint(at, 0xb0);
    const height = width && uint(width[1], 0xba);
    if (width && height) return { width: width[0], height: height[0] };
  }
  return { width: 0, height: 0 };
}
