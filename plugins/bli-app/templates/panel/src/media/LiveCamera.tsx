/**
 * A camera watched live: MJPEG first, HLS once it is really playing.
 *
 *   <Show when={name()} keyed>{() => <LiveCamera camera={createCamera(address)} onMode={setMode} class="viewer__picture" />}</Show>
 *
 * The SDK describes a camera (`snapshotUrl`, `mjpegUrl`, `hlsUrl`,
 * `supportsRtsp`); this is how the app shows one, so it lives in the app.
 *
 *   1. MJPEG at once — an `<img>` on `mjpegUrl()`, the fastest first picture.
 *   2. If the camera streams RTSP (`supportsRtsp`) and this browser can play
 *      HLS, a muted inline `<video>` starts on `hlsUrl()` UNDER the picture —
 *      natively where `canPlayType('application/vnd.apple.mpegurl')` says so
 *      (Safari, iOS, LG webOS), elsewhere through hls.js, loaded only now
 *      (`import()`), so an app that never opens a live view never pays for it.
 *   3. At the first frame actually presented — `requestVideoFrameCallback`
 *      where it exists, else the first `timeupdate` past 0 (Chrome 68 has no
 *      rVFC) — the picture fades out over the video and the MJPEG is CLOSED:
 *      an open MJPEG is a response that never ends, holding one of the
 *      browser's few connections to the gateway, which HIP needs.
 *   4. If HLS errors or never starts, the MJPEG stays. If the stream dies
 *      after the handover — an error, its end, or a stall that does not
 *      resume — the MJPEG comes back the way it left: over the video, which
 *      keeps its last frame until the picture has one. If the MJPEG fails,
 *      polled snapshots replace it.
 *   5. A failed HLS is not final: it is tried again after HLS_RETRY_MS (5 s,
 *      15 s, 60 s, then every 60 s while mounted), the old player destroyed
 *      first, and a stream that plays again starts the backoff over. The
 *      gateway's mediamtx closes a camera's muxer when the camera reconnects
 *      or its path is reloaded, answers the playlist 500 meanwhile, and makes
 *      a new muxer on the next request — numbered from the start again, so
 *      hls.js's next blocking reload (`_HLS_msn`) gets a 400 it never retries.
 *      Only what a retry cannot fix is not retried: a refused or ended
 *      session, a browser that cannot play HLS.
 *   6. A 401 from /hls/ is a refused session only when the gateway session
 *      is gone. mediamtx 1.21.1 and later also answer 401 to an HLS session
 *      they have forgotten (30 s unused — a throttled background tab — or 30 s
 *      after its muxer closed) while the gateway session is fine. So, signed
 *      in by `whoami`, a 401 asks the SDK's own probe (`sessionAlive`: a
 *      handshake on /ws/hip, which answers X-Basic and so can never raise the
 *      credential dialog). Still valid: a lapsed HLS session, retried like any
 *      failure — a fresh start asks index.m3u8, which makes a new session.
 *      Refused: HLS stops, as for a sign-out. A probe that cannot say — it
 *      failed, or has not answered in SESSION_PROBE_GUARD_MS — has not said
 *      refused: a network blip during a 401 is retried like any failure, and
 *      the next 401, if the session really is gone, asks again. A 403 always
 *      stops.
 *
 * `onMode` says which is on screen: 'mjpeg', 'hls' or 'stills' — and so does
 * `data-live-mode` on the box, for a browser check. Mount it afresh per
 * camera (`<Show when={name} keyed>`): another camera is a fresh start.
 *
 * The video is still a video: playing full screen it holds off a TV's screen
 * saver, and the keep-awake clip lets go (src/tv/keepAwake.ts); in a tile it
 * does not count. It has no controls and no tabindex, so a remote never lands
 * on it. Styles are inline and Chrome 68 safe (top/left/width/height, never
 * `inset`), and the box isolates its layers, so the picture never covers a
 * button the app puts beside or over it.
 *
 * Under the per-app Content-Security-Policy: `/a/webview/` is in img-src,
 * `/hls/` in media-src and connect-src (hls.js fetches with XHR), `blob:` in
 * media-src (hls.js plays through a blob: MediaSource URL) and worker-src
 * (its demuxer worker), and `data:` in img-src (the blank that closes the
 * MJPEG).
 *
 * The session. /hls/ is mediamtx behind the gateway's lighttpd, and it
 * authenticates each request by its `session` cookie (the gateway's
 * mediamtx 0.23, which checks it with the gateway). A request carrying the
 * cookie that the gateway refuses gets a bare 401; a request carrying NO
 * session cookie gets 401 with `WWW-Authenticate: Basic` — and a browser
 * answers that with its own credential dialog, the trap the SDK avoids
 * everywhere else. HLS cannot omit the cookie (it is the credential), so it
 * never asks without one: the readable `whoami` cookie is set and emptied
 * with the session cookie, and HLS starts only while it says signed in;
 * hls.js checks it again before every request (`xhrSetup` throws, so the
 * request is never sent) and a 403 drops HLS at once — a 401 only once the
 * gateway session is known gone (item 6).
 *
 * FIXME: a NATIVE player (Safari, webOS) fetches its own playlist refreshes,
 * which cannot be checked one by one. Signing out here unmounts the view, but
 * a sign-out from another tab of the same browser, mid-stream, leaves this
 * player asking /hls/ with no session cookie — and that 401 carries
 * `WWW-Authenticate: Basic`, the credential dialog. Closing it needs either
 * a signal across tabs (a `storage` event on the whoami cookie's change, or a
 * BroadcastChannel from the SDK's signOut) that stops the player, or mediamtx
 * dropping the Basic challenge (a change on the gateway). Not done.
 */

import { Show, createEffect, createMemo, createSignal, onCleanup } from 'solid-js';
import type { JSX } from '@solidjs/web';
import type Hls from 'hls.js';
import { Api, currentIdentity } from '@khimo/bli-app-core';

export type LiveMode = 'mjpeg' | 'hls' | 'stills';

/** What LiveCamera needs of a camera: the SDK's `Camera` façade (`useCamera`) has it all. */
export interface LiveCameraSource {
  mjpegUrl(): string;
  snapshotUrl(cacheBust?: string | number): string;
  hlsUrl(options?: { readonly substream?: boolean }): string;
  readonly supportsRtsp: boolean;
  readonly supportsSubstream: boolean;
}

/** A 1×1 transparent GIF: setting it as the `src` aborts the MJPEG response. */
export const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

/**
 * How long HLS may take to show its first frame before it is given up.
 *
 * A guard, not a synchronisation: everything else here waits on media
 * events. But a gateway may serve a playlist that never gets a segment (the
 * camera's RTSP is down, the transcoder cannot start), and hls.js then keeps
 * retrying — a decoder and a connection held for a stream that will not
 * come, while the MJPEG already shows the picture. 15 s is several segment
 * durations: a stream that starts at all has started by then.
 */
export const HLS_START_GUARD_MS = 15000;

/**
 * How long the video may stall (`waiting`/`stalled` with no progress) before
 * it is given up and the MJPEG comes back. A guard, like the one above: the
 * events say a stall began, but nothing says a stream will never resume —
 * and after the handover the MJPEG is closed, so a frozen frame would stay.
 * 10 s is several segments; a live stream that recovers has by then.
 */
export const HLS_STALL_GUARD_MS = 10000;

/**
 * Slack after the fade's own duration before the MJPEG is closed anyway. A
 * guard: transitionend does not come where no transition runs (a background
 * tab, a hidden subtree), and the MJPEG must not stay open beside the video.
 */
export const FADE_GUARD_SLACK_MS = 250;

/**
 * How long after a failure HLS is tried again — the first retry, the second,
 * then the last for every one after, while the camera is on screen. Retry
 * timers, not waits: the MJPEG shows the picture meanwhile.
 */
export const HLS_RETRY_MS: readonly number[] = [5000, 15000, 60000];

/**
 * After the handover the MJPEG is closed; when HLS fails it is opened again
 * OVER the video, whose last frame stays until the picture has one (its
 * `load`). A guard for a picture that never reports its frame: the video
 * goes anyway.
 */
export const HANDBACK_GUARD_MS = 3000;

/**
 * How long the session probe asked on a 401 may take before its answer is
 * not waited for. A guard, not a synchronisation: the probe settles on its
 * own, but the SDK's bounds a handshake that never answers at 30 s, and
 * meanwhile this player decides nothing. No answer is not "refused": HLS is
 * retried, after the backoff.
 */
export const SESSION_PROBE_GUARD_MS = 10000;

/** How often a snapshot is fetched when the MJPEG has failed: a refresh rate, not a wait. */
export const STILL_REFRESH_MS = 2000;

const HLS_TYPE = 'application/vnd.apple.mpegurl';

const LAYER: JSX.CSSProperties = { position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', display: 'block' };

type FrameCallbackVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };

/**
 * hls.js, loaded once: every attempt (a retry, a remount)
 * waits on the same load instead of starting another. A failed load is
 * forgotten, so a later attempt can try again.
 */
let hlsModule: Promise<typeof import('hls.js/light')> | undefined;
function loadHls(): Promise<typeof import('hls.js/light')> {
  hlsModule ??= import('hls.js/light').catch((error: unknown) => { hlsModule = undefined; throw error; });
  return hlsModule;
}

/** Signed in, by the cookie that lives and dies with the session (see above). */
const signedIn = (): boolean => currentIdentity() !== null;

/**
 * Whether the gateway still honours the session: the SDK's probe, a handshake
 * on /ws/hip — never a request that could earn a credential dialog. Same
 * origin, as BliApp's default; an app on another base passes its own.
 *
 * Resolves true (alive) or false (refused); REJECTS when it cannot say. A
 * browser reports a handshake the gateway refused and one the network lost
 * the same way, so a failed handshake is read as refused only when the
 * gateway is there to have refused it: it answers HTTP — a HEAD on the
 * publishing document with cookies omitted, whose 401 can never raise the
 * credential dialog. No answer at all is the network, not a sign-out.
 *
 * FIXME: a handshake the gateway fails for another reason while it answers
 * HTTP (a /ws/hip restarting) still reads as refused. Telling them apart
 * needs the SDK's probeSession to say which (`refused` | `unreachable`); the
 * close event a browser gives a failed handshake carries neither.
 */
export const gatewaySessionAlive = async (): Promise<boolean> => {
  if (await new Api({ baseUrl: '' }).probeSession()) return true;
  const abort = typeof AbortController === 'function' ? new AbortController() : undefined;
  const bound = window.setTimeout(() => abort?.abort(), SESSION_PROBE_GUARD_MS);
  try {
    await fetch('/blgwpservices.json', { method: 'HEAD', credentials: 'omit', cache: 'no-store', ...(abort ? { signal: abort.signal } : {}) });
    return false; // the gateway answered: the handshake was refused
  } finally {
    window.clearTimeout(bound);
  }
};

/** A CSS time list (`0.28s, 100ms`) as its longest value, in milliseconds. */
function longestMs(list: string): number {
  return Math.max(0, ...list.split(',').map((t) => {
    const value = parseFloat(t);
    if (!(value > 0)) return 0;
    return /ms\s*$/.test(t) ? value : value * 1000;
  }));
}

/** No transition will run on an element that is not rendered. */
function rendered(el: Element): boolean {
  if (!el.isConnected) return false;
  for (let at: Element | null = el; at; at = at.parentElement) {
    if (getComputedStyle(at).display === 'none') return false;
  }
  return true;
}

export function LiveCamera(props: {
  camera: LiveCameraSource;
  /** The camera's low-resolution stream, where it has one: for a tile, not a full screen. */
  substream?: boolean;
  onMode?: (mode: LiveMode) => void;
  /** Sizes the box; the picture and the video fill it. */
  class?: string;
  fit?: 'contain' | 'cover';
  /**
   * Asked on a 401 from /hls/ while signed in: does the gateway still honour
   * the session? True: a lapsed HLS session, retried. False: refused, HLS
   * ends. A rejection, or no answer in SESSION_PROBE_GUARD_MS, says neither:
   * retried. Default `gatewaySessionAlive`; an app whose BliApp has another
   * `baseUrl` passes its own, built on `useSession().api.probeSession()`.
   */
  sessionAlive?: () => Promise<boolean>;
}): JSX.Element {
  const fit = (): 'contain' | 'cover' => props.fit ?? 'contain';
  const url = createMemo(() => props.camera.hlsUrl({ substream: (props.substream ?? false) && props.camera.supportsSubstream }));
  const [picture, setPicture] = createSignal<'mjpeg' | 'stills'>('mjpeg');
  // Seeded from the camera (a writable derivation): a retry or a failure writes it.
  const [wantVideo, setWantVideo] = createSignal(() => props.camera.supportsRtsp && signedIn());
  /*
   * The player's state machine. Each part is a signal the view draws, and the same value in `now`, written in the same
   * breath: the handlers, timers and media callbacks below decide on the state as it is at that instant, and a
   * signal's write is read back only after the flush.
   */
  const now = { handed: false, handingBack: false, activeUrl: '', picture: 'mjpeg' as 'mjpeg' | 'stills' };
  const [handed, writeHanded] = createSignal(false);
  const setHanded = (v: boolean): void => { now.handed = v; writeHanded(v); };
  const [pictureClosed, setPictureClosed] = createSignal(false);
  // HLS failed after the handover: the picture is back over the video, which
  // goes once the picture has a frame.
  const [handingBack, writeHandingBack] = createSignal(false);
  const setHandingBack = (v: boolean): void => { now.handingBack = v; writeHandingBack(v); };
  // The stream the video plays. A new `url` (the substream asked for, or
  // not) while handed over waits for the picture to cover the old one.
  const [activeUrl, writeActiveUrl] = createSignal('');
  const setActiveUrl = (v: string): void => { now.activeUrl = v; writeActiveUrl(v); };
  const showPicture = (v: 'mjpeg' | 'stills'): void => { now.picture = v; setPicture(v); };
  // What follows a hand-back: try HLS again later, start the new stream at
  // once, or nothing (the session is refused). The strongest wins.
  let afterHandBack: 'retry' | 'restart' | 'stop' = 'retry';
  const RANK = { retry: 0, restart: 1, stop: 2 } as const;
  const after = (next: 'retry' | 'restart' | 'stop'): void => {
    if (RANK[next] > RANK[afterHandBack]) afterHandBack = next;
  };
  const [tick, setTick] = createSignal(0);
  let video: HTMLVideoElement | undefined;
  let shown: HTMLImageElement | undefined;
  let still: number | undefined;
  let retry: number | undefined;
  let retries = 0;

  /** HLS once more, after the backoff — unless the session has gone meanwhile. */
  const scheduleRetry = (): void => {
    window.clearTimeout(retry);
    const wait = HLS_RETRY_MS[Math.min(retries, HLS_RETRY_MS.length - 1)]!;
    retries += 1;
    retry = window.setTimeout(() => {
      retry = undefined;
      if (signedIn()) setWantVideo(true);
    }, wait);
  };

  const mode = createMemo<LiveMode>(() => (handed() ? 'hls' : picture()));
  createEffect(mode, (m) => { props.onMode?.(m); });

  const pictureSrc = createMemo(() => (picture() === 'mjpeg' ? props.camera.mjpegUrl() : props.camera.snapshotUrl(tick())));

  // Whenever the picture element goes away — closed after the handover, or
  // the component disposed — its source becomes the blank, which aborts the
  // never-ending MJPEG response (removing the element alone may not).
  createEffect(pictureClosed, (closed) => {
    const el = shown;
    if (closed || !el) return undefined;
    return () => { el.src = BLANK; };
  });

  // The pending snapshot refresh and HLS retry, if any, go with the component.
  onCleanup(() => { window.clearTimeout(still); window.clearTimeout(retry); });

  // Handing back: the video goes when the picture has a frame (onLoad below)
  // or, if the picture never says, when the guard ends; then HLS is retried.
  const handedBack = (): void => {
    if (!now.handingBack) return;
    const next = afterHandBack;
    afterHandBack = 'retry';
    setHandingBack(false);
    if (next === 'restart' && signedIn()) { setActiveUrl(url()); return; } // the old player goes, the new starts
    setWantVideo(false);
    if (next === 'retry') scheduleRetry();
  };

  // Another stream asked for (and the first one). Handed over, the picture covers the old one first (handedBack
  // restarts on the new); otherwise it starts at once, under the picture that is already there.
  createEffect(url, (asked) => {
    if (asked === now.activeUrl) return;
    if (now.handed || now.handingBack) {
      after('restart');
      setHanded(false);
      setPictureClosed(false);
      setHandingBack(true);
    } else setActiveUrl(asked);
  });
  createEffect(handingBack, (back) => {
    if (!back) return undefined;
    const guard = window.setTimeout(handedBack, HANDBACK_GUARD_MS);
    return () => window.clearTimeout(guard);
  });

  // HLS: started under the picture, handed over at its first frame. The effect's apply runs after the DOM has the
  // <video> (drawn by the same change of wantVideo).
  createEffect(() => ({ want: wantVideo(), stream: activeUrl() }), ({ want, stream }) => {
    const v = video as FrameCallbackVideo | undefined;
    if (!want || !v || !v.isConnected || stream === '') return undefined;
    let cancelled = false;
    let player: Hls | undefined;
    let stall: number | undefined;
    let stalledAt = 0;
    // Until the first frame, a 'waiting' is the stream starting (play() with
    // nothing buffered fires one), and the start guard owns that time.
    let first = false;
    let failed = false;
    // A 401 is being told apart (a lapsed HLS session or a refused one):
    // nothing else this player says decides meanwhile.
    let deciding = false;
    // This attempt is over. Before the handover the MJPEG is still the
    // picture: the video goes at once. After it, the picture comes back over
    // the video first. Then HLS is tried again, when a retry can help.
    const end = (again: boolean, decided = false): void => {
      if (cancelled || failed || (deciding && !decided)) return;
      failed = true;
      window.clearTimeout(guard);
      if (stall !== undefined) { window.clearTimeout(stall); stall = undefined; }
      setPictureClosed(false);
      setHanded(false);
      // After the handover, the picture covers the video first, retried or not.
      if (first) { after(again ? 'retry' : 'stop'); setHandingBack(true); return; }
      setWantVideo(false);
      if (again) scheduleRetry();
    };
    const giveUp = (): void => end(true);
    const refused = (): void => end(false);
    // A 401 (item 6 above): signed out, it is final; signed in, the gateway
    // session decides — a lapsed HLS session is retried, a refused one is not,
    // and a probe that cannot say (failed, or no answer in time) is retried:
    // only a positive "refused" ends HLS.
    let probing: number | undefined;
    const unauthorized = (): void => {
      if (cancelled || failed || deciding) return;
      if (!signedIn()) { refused(); return; }
      deciding = true;
      let answered = false;
      const decide = (again: boolean): void => {
        if (answered) return;
        answered = true;
        window.clearTimeout(probing);
        probing = undefined;
        end(again, true);
      };
      probing = window.setTimeout(() => decide(true), SESSION_PROBE_GUARD_MS);
      let asked: Promise<boolean>;
      try { asked = (props.sessionAlive ?? gatewaySessionAlive)(); } catch (error) { asked = Promise.reject(error); }
      asked.then((alive) => decide(alive === true), () => decide(true));
    };
    const guard = window.setTimeout(giveUp, HLS_START_GUARD_MS);
    const frame = (): void => {
      if (cancelled || failed) return;
      window.clearTimeout(guard);
      first = true;
      retries = 0;
      setHanded(true);
    };
    const onTime = (): void => {
      if (v.currentTime > 0) { v.removeEventListener('timeupdate', onTime); frame(); }
    };
    const onPlaying = (): void => {
      if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(frame);
      else v.addEventListener('timeupdate', onTime);
    };
    // A stall starts the stall guard; progress or playing again clears it.
    const onStall = (): void => {
      if (!first || stall !== undefined) return;
      stalledAt = v.currentTime;
      stall = window.setTimeout(giveUp, HLS_STALL_GUARD_MS);
    };
    const onResume = (): void => {
      if (stall === undefined || v.currentTime <= stalledAt) return;
      window.clearTimeout(stall);
      stall = undefined;
    };
    const onPlayingAgain = (): void => {
      if (stall !== undefined) { window.clearTimeout(stall); stall = undefined; }
    };
    v.addEventListener('playing', onPlaying);
    v.addEventListener('playing', onPlayingAgain);
    v.addEventListener('error', giveUp);
    v.addEventListener('ended', giveUp);
    v.addEventListener('waiting', onStall);
    v.addEventListener('stalled', onStall);
    v.addEventListener('timeupdate', onResume);

    if (!signedIn()) {
      refused();
    } else if (v.canPlayType(HLS_TYPE) !== '') {
      v.src = stream;
      v.play().catch(() => undefined); // autoplay refused: the guard gives up
    } else {
      loadHls()
        .then(({ default: HlsPlayer }) => {
          if (cancelled) return;
          if (!HlsPlayer.isSupported()) { refused(); return; }
          player = new HlsPlayer({
            lowLatencyMode: false,
            // Before every request: signed out means no session cookie, and
            // that request would earn a credential dialog. Throwing here makes
            // hls.js report a load error without sending it.
            xhrSetup: () => {
              if (signedIn()) return;
              refused();
              throw new Error('signed out: /hls/ is not asked without a session');
            },
          });
          player.on(HlsPlayer.Events.ERROR, (_event, data) => {
            const code = data.response?.code;
            if (code === 403) refused();
            else if (code === 401) unauthorized();
            else if (data.fatal) giveUp();
          });
          player.loadSource(stream);
          player.attachMedia(v);
          v.play().catch(() => undefined);
        })
        // hls.js that did not load (a chunk refused, the network) or threw
        // while starting: a retry can help. A browser that keeps a failed
        // dynamic import in its module map (the HTML spec before 2024, so
        // Chrome 68) fails each retry at once and with no request — one
        // cheap failure per backoff step, not a spin.
        .catch(giveUp);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(guard);
      window.clearTimeout(probing);
      if (stall !== undefined) window.clearTimeout(stall);
      v.removeEventListener('playing', onPlaying);
      v.removeEventListener('playing', onPlayingAgain);
      v.removeEventListener('timeupdate', onTime);
      v.removeEventListener('timeupdate', onResume);
      v.removeEventListener('error', giveUp);
      v.removeEventListener('ended', giveUp);
      v.removeEventListener('waiting', onStall);
      v.removeEventListener('stalled', onStall);
      player?.destroy();
      v.pause();
      v.removeAttribute('src');
      v.load(); // lets go of the decoder and the connection
    };
  });

  // After the handover the picture fades out over the video, then closes.
  // Closed when the fade ends or is cancelled, at once when no fade will run
  // (reduced motion, no duration, not rendered), and by the fade guard when
  // the browser never says (a background tab runs no transitions).
  createEffect(() => handed() && !pictureClosed(), (fading) => {
    const el = shown;
    if (!fading || !el) return undefined;
    const close = (): void => { setPictureClosed(true); };
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const style = getComputedStyle(el);
    const fade = longestMs(style.transitionDuration || '0s') + longestMs(style.transitionDelay || '0s');
    if (reduced || fade === 0 || !rendered(el)) { close(); return undefined; }
    el.addEventListener('transitionend', close);
    el.addEventListener('transitioncancel', close);
    const guard = window.setTimeout(close, fade + FADE_GUARD_SLACK_MS);
    return () => {
      el.removeEventListener('transitionend', close);
      el.removeEventListener('transitioncancel', close);
      window.clearTimeout(guard);
    };
  });

  // Snapshots, when the MJPEG failed: the next one after each arrives.
  const nextStill = (): void => {
    if (now.picture !== 'stills' || now.handed) return;
    window.clearTimeout(still);
    still = window.setTimeout(() => { still = undefined; setTick((t) => t + 1); }, STILL_REFRESH_MS);
  };

  return (
    // `isolation` makes the box its own stacking context: the layers' z-index
    // stays inside it instead of painting over the app's controls beside it
    // (Chrome 41+, so Chrome 68 too).
    <div class={props.class} data-live-mode={mode()} style={{ position: 'relative', overflow: 'hidden', isolation: 'isolate' }}>
      <Show when={wantVideo()}>
        {/* `muted` the attribute is only the default; the property is what keeps an autoplaying video silent. */}
        <video ref={(el) => { el.muted = true; video = el; }} muted playsinline autoplay aria-hidden="true"
               style={{ ...LAYER, 'object-fit': fit(), 'z-index': '0' }} />
      </Show>
      <Show when={!pictureClosed()}>
        <img ref={(el) => { shown = el; }} alt=""
             src={pictureSrc()}
             onError={() => { if (now.picture === 'mjpeg') showPicture('stills'); else nextStill(); }}
             onLoad={() => { handedBack(); nextStill(); }}
             style={{ ...LAYER, 'object-fit': fit(), 'z-index': '1', opacity: handed() ? '0' : '1', transition: 'opacity 280ms ease-out' }} />
      </Show>
    </div>
  );
}
