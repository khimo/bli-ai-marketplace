/**
 * Keep the TV from starting its screen saver while the app is on screen.
 *
 * LG's rule (webOS TV developer guide, "Screen Saver"): the screen saver
 * starts after a few minutes without a key press — on an OLED "just a few
 * minutes" — and "while video is being played in full screen, the screensaver
 * does not appear". Nothing else holds it off: LG provides no API for it,
 * `navigator.wakeLock` is not supported, and DOM activity (a clock, a
 * slideshow, refreshed camera snapshots) does not count. "Full screen" is
 * defined in LG's FAQ: the video covers 100% of the viewport at 0,0, and
 * `transform`, `border` or opacity on it "may result in launching
 * Screensaver". A hidden 1×1 clip therefore does nothing.
 *
 * So: whenever no video of the app's own plays full screen, a clip plays that
 * does — muted, looping, fixed at 0,0 and 100% × 100%, at z-index -1. That
 * puts it above the canvas and beneath `body` and `#root`, which paint the
 * app's background over it: the viewer never sees it, the TV sees a
 * full-screen video. When the app plays a full-screen video of its own (a
 * camera opened big over HLS) that one does the job, and the clip stops and
 * lets go of its source: a TV has few hardware decoders, and a paused video
 * still holds one. A video in a tile does not count, so the clip keeps
 * playing alongside it.
 *
 * Event-driven: media events (caught on the way down, they do not bubble), a
 * MutationObserver for videos added, removed or restyled, and resize. Never a
 * timer.
 *
 * The clip is keepawake.mp4 beside this file: black, 64×64, 29.97 fps,
 * H.264 Constrained Baseline level 3.0, video only, 2 s, 2.3 kB — and
 * keepawake.webm, its VP8 twin, for a browser without H.264 (an open-source
 * Chromium, such as the Chrome 68 that tv-verify runs).
 *
 * 64×64 is not a whim. Measured on an LG webOS 5 TV, one clip at a time: no
 * 16×16 clip ever played (5 or 30 fps, with or without audio), so the screen
 * saver came; every clip from 64×64 up played, and held it off. Picture size
 * is the only thing that mattered. LG's media pages give maximums only. A
 * Chrome 68 on a computer decodes 16×16 in software, so a check there cannot
 * prove a TV's hardware decoder accepts a clip: only a TV can.
 *
 * Both are imported (`?url`), so the build names them by their content
 * (keepawake-<hash>.mp4). The gateway serves an app's files with a ten-year
 * cache and revalidates only index.html: a clip under a fixed name stays the
 * copy a TV loaded first, whatever an update ships. vite.config.ts keeps
 * media out of inlining, because Vite would otherwise turn a 2 kB clip into
 * a data: URI, and the per-app CSP allows media from the app's own directory
 * and blob:, never data:.
 *
 * Requirement for the app: `html`, `body` and `#root` paint an opaque
 * background (the template's tv.css does). The clip is black and sits under
 * them; an app with a transparent root would show it. Measured on Chrome 68:
 * an opaque full-screen `#root` hides it, and so do `html` and `body`
 * together — but `body` alone does NOT (with `html` transparent its
 * background is painted on the canvas, beneath the clip). tv-verify checks.
 *
 * Measured on an LG webOS 5 TV inside the B&O Home Control frame: this clip,
 * so placed — covered by the app's opaque background, muted, looping — holds
 * the screen saver off. The same clip in a 64×64 corner at opacity 0 does not
 * (LG's FAQ: only 100% of the viewport at 0,0 counts).
 */

import { createEffect, createMemo, type Accessor } from 'solid-js';

import clipMp4 from './keepawake.mp4?url';
import clipWebm from './keepawake.webm?url';

export const KEEP_AWAKE_CLIP: string = clipMp4;
export const KEEP_AWAKE_CLIP_WEBM: string = clipWebm;

/** H.264 wherever it plays; the WebM only where it does not. */
const clipFor = (video: HTMLVideoElement): string =>
  (video.canPlayType('video/mp4; codecs="avc1.42E01E"') !== '' ? KEEP_AWAKE_CLIP : KEEP_AWAKE_CLIP_WEBM);

const playing = (video: HTMLVideoElement): boolean => !video.paused && !video.ended;

/** Covers the whole viewport at 0,0 — what webOS counts as full screen. */
function fullScreen(video: HTMLVideoElement): boolean {
  const r = video.getBoundingClientRect();
  return r.left <= 0 && r.top <= 0 && r.right >= window.innerWidth && r.bottom >= window.innerHeight;
}

/**
 * The clip, from now until the returned stop: placed behind the app,
 * playing whenever no video of the app's plays full screen. Framework-free;
 * each edition's binding below starts and stops it with the app's root.
 */
export function installKeepAwake(): () => void {
  const clip = document.createElement('video');
  clip.setAttribute('data-keep-awake', '');
  clip.setAttribute('aria-hidden', 'true');
  clip.setAttribute('playsinline', '');
  clip.tabIndex = -1;
  clip.muted = true;
  clip.loop = true;
  const source = clipFor(clip);
  clip.src = source;
  // Full screen as LG defines it, beneath the app, never in the way. No
  // opacity, transform or border: each may let the screen saver start.
  Object.assign(clip.style, {
    position: 'fixed', top: '0px', left: '0px', width: '100%', height: '100%',
    objectFit: 'fill', zIndex: '-1', pointerEvents: 'none', background: '#000',
  });
  document.body.appendChild(clip);

  const settle = (): void => {
    const others = Array.from(document.querySelectorAll('video')).filter((v) => v !== clip);
    if (others.some((v) => playing(v) && fullScreen(v))) {
      if (clip.hasAttribute('src')) {
        clip.pause();
        clip.removeAttribute('src');
        clip.load(); // releases the decoder
      }
      return;
    }
    if (!clip.hasAttribute('src')) clip.src = source;
    // A refusal (autoplay policy, no decoder free) is not worth an error on
    // screen; the next media event, DOM change or resize tries again.
    if (clip.paused) clip.play().catch(() => undefined);
  };

  const events = ['play', 'playing', 'pause', 'ended', 'emptied'];
  const onMedia = (event: Event): void => { if (event.target !== clip) settle(); };
  for (const name of events) document.addEventListener(name, onMedia, true);
  const observer = new MutationObserver(settle);
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  window.addEventListener('resize', settle);
  settle();

  return () => {
    observer.disconnect();
    window.removeEventListener('resize', settle);
    for (const name of events) document.removeEventListener(name, onMedia, true);
    clip.pause();
    clip.remove();
  };
}

/** Call once, in the app's root (under its owner), for as long as the app is on screen; `active` switches it. */
export function createKeepAwake(active: Accessor<boolean> = () => true): void {
  // A memo: the clip starts and stops only when `active` flips.
  const on = createMemo(() => !!active());
  createEffect(on, (isOn) => (isOn ? installKeepAwake() : undefined));
}
