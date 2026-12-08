/**
 * __APP_NAME__ — a panel for a TV, driven by its remote.
 *
 * Declared `inputs: ["remote"]` in blapp.config.json: it must be fully usable
 * with the arrows, OK and Back alone, on LG webOS 5 (Chrome 68). The rules
 * that keep it so are in the `bli-app:tv` skill; the short form:
 *
 *   · every control is a <button data-nav> — OK is a click, the Magic Remote's
 *     pointer is a click, and `createRemoteNavigation` moves between them;
 *   · something always has focus, and focus is drawn big;
 *   · Back closes what is open, and at the top level is left to the TV;
 *   · the TV is kept awake while the app is on screen (`createKeepAwake`);
 *   · every resource is shown as the installer's published hints say
 *     (`src/hints.ts`): Confirm asks first, Compact is drawn compact, "On
 *     scenes view" puts it on the shelf and "On camera view" over every
 *     camera of its zone, with the control its type calls for. The only
 *     exceptions are the author's written ones, in the README's "App rules
 *     on top of the published hints".
 *
 * A Solid component runs once: every value is read where it is drawn
 * (`bli.index`, `link.state`, `props.scene`), never copied into a local.
 *
 * Everything on screen comes from HIP and `/blgwpservices.json`, like any
 * panel (see the `bli-app:rules` skill).
 */

import { createMemo, createSignal, For, Match, onSettled, Show, Switch, type Accessor } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';
import {
  createButton, createCamera, createConnection, createDimmer, createGpio, createMacro, createResourceState, createShade,
  useBli, type PendingInfo, type Resource,
} from '@khimo/bli-app';
import { BliApp, useSession } from '@khimo/bli-app/auth';

import { createRemoteNavigation } from './tv/focus.js';
import { TvSignIn, TvSkeleton, TvTerms, TvWaiting } from './tv/SessionScreens.jsx';
import { EffectsSetting } from './panel/Effects.jsx';
import { SignOutButton } from './tv/SignOut.jsx';
import { createKeepAwake } from './tv/keepAwake.js';
import { TvWhatsNew } from './tv/WhatsNew.jsx';
import { publishedChangelog } from './whatsNew.js';
import { asksFirst, isCompact, onCameraView, onDimmerView, onScenesView, onShadeView } from './hints.js';
import { createPressFeedback } from './press.js';
import { LiveCamera } from './media/LiveCamera.jsx';

export function App(): JSX.Element {
  // From the first screen on, sign-in included: a TV left on the app must not
  // blank itself because nothing it counts as media is playing.
  createKeepAwake();
  // OK on the remote, the Magic Remote's pointer: every press shows (tv.css).
  createPressFeedback();
  return (
    <BliApp
      deviceName="__APP_ID__"
      // On by default here, off in the SDK: a TV is signed in once and left
      // signed in. The viewer can untick it on the sign-in screen.
      keepSignedIn
      // The sign-in and terms screens are the app's own: drawn for a remote
      // and a sofa, in this app's design. The SDK's defaults are for a tablet.
      login={(auth) => <TvSignIn auth={auth} appName="__APP_NAME__" />}
      terms={(terms) => <TvTerms terms={terms} />}
      // From the session check until the first document: the TV's frame,
      // and the remote's cursor for the terms if they are asked for then.
      fallback={<TvWaiting appName="__APP_NAME__" />}
    >
      <SignedIn />
    </BliApp>
  );
}

/** The panel, with the session's sign-out. Only BliApp has a session. */
function SignedIn(): JSX.Element {
  const session = useSession();
  return <Panel onSignOut={() => { session.auth.signOut().catch(() => undefined); }} />;
}

const key = (resource: Resource): string => { const a = resource.address; return `${a.area}/${a.zone}/${a.type}/${a.name}`; };

/**
 * How a resource put "On camera view" is operated in place, from its type
 * and its hints — never from its name: a scene (MACRO, BUTTON) its scene
 * button, a light (DIMMER, or a GPIO on the dimmer view), a shade (SHADE, or
 * a GPIO on the shade view), and any other GPIO its on/off switch (never a
 * scene button: that would send it a macro's FIRE).
 *
 * FIXME: a type with no control small enough to sit on a camera — a
 * thermostat, a renderer, an alarm — is left out (undefined), never fired as
 * a scene. Offer one here once the app has a compact control for it.
 */
type BubbleKind = 'scene' | 'light' | 'shade' | 'switch';
function bubbleKind(resource: Resource): BubbleKind | undefined {
  switch (resource.type) {
    case 'MACRO':
    case 'BUTTON': return 'scene';
    case 'DIMMER': return 'light';
    case 'SHADE': return 'shade';
    case 'GPIO': return onDimmerView(resource) ? 'light' : onShadeView(resource) ? 'shade' : 'switch';
    default: return undefined;
  }
}

/**
 * In flight from the press until it is done: until the gateway answers, and
 * after that for as long as a state it asked for — one the resource declares
 * — has not arrived. A command that asks for no declared state (a shade's
 * STOP, a macro's FIRE) is done at the answer, or it would breathe until the
 * overlay window ends over nothing that will ever come.
 */
const inFlight = (pending: readonly PendingInfo[], states: readonly string[], command: string, match: (p: PendingInfo) => boolean = () => true): boolean =>
  pending.some((p) => p.command === command && match(p) && (p.phase === 'sent' || Object.keys(p.intent).some((s) => states.includes(s))));

/**
 * The installer's Confirm, for any control: `guard(verb, go)` asks "<verb>
 * <name>?" first exactly when the resource's hint says so, else goes at once.
 * The question is drawn at the top of the page: inside a row or over the
 * camera, a transformed or clipped ancestor would trap a position: fixed
 * dialog.
 */
function createConfirm(resource: () => Resource): { guard: (verb: string, go: () => void) => void; Question: () => JSX.Element } {
  const [asking, setAsking] = createSignal<{ readonly verb: string; readonly go: () => void } | null>(null);
  return {
    guard: (verb, go) => (asksFirst(resource()) ? setAsking({ verb, go }) : go()),
    Question: () => (
      <Show when={asking()}>{(question) => (
        <Portal mount={document.body}>
          <div class="session session--over" role="dialog" aria-modal="true" aria-label={`${question().verb} ${resource().name}?`}>
            <div class="session__card">
              <h1 class="session__title">{question().verb} {resource().name}?</h1>
              <button type="button" class="session__primary" data-nav-default="" data-nav-back=""
                      onClick={() => setAsking(null)}>
                Cancel
              </button>
              <button type="button" class="session__secondary" onClick={() => { const { go } = question(); setAsking(null); go(); }}>
                {question().verb}
              </button>
            </div>
          </div>
        </Portal>
      )}</Show>
    ),
  };
}

/**
 * `onSignOut` puts the sign-out mark in the corner. Every app has one unless
 * its author asked for none: then stop passing it, and say so in the README.
 */
export function Panel(props: { readonly onSignOut?: () => void }): JSX.Element {
  // Here too, not only in App: the demo and the tests mount Panel alone.
  createPressFeedback();
  const bli = useBli();
  const link = createConnection();
  const [open, setOpen] = createSignal<Resource | null>(null);

  // Back closes the camera; with nothing open it belongs to the TV.
  createRemoteNavigation({
    onBack: () => {
      if (!open()) return false;
      setOpen(null);
      return true;
    },
  });

  // Scenes the installer left on the scenes view. A BUTTON can be there too;
  // this shelf fires MACROs only — a BUTTON runs as ButtonScene does below.
  const scenes = (): Resource[] => bli.index.byType('MACRO').filter((r) => !r.hide && onScenesView(r));
  // …and what the installer put "On camera view": the publishing document ties it to
  // the ZONE, not to one camera, so every camera of the zone offers the same.
  // Every type may carry it; a scene taken off the scenes view still belongs.
  const onCamera = (camera: Resource): Resource[] =>
    bli.index.resourcesOf(camera.zone)
      .filter((r) => !r.hide && r.type !== 'CAMERA' && onCameraView(r) && bubbleKind(r) !== undefined);
  const cameras = (): Resource[] => bli.index.byType('CAMERA').filter((r) => !r.hide);

  // Past BliApp's bounded wait the panel mounts while the document loads.
  return (
    <Show when={!(bli.isLoadingIndex() && bli.index.areas.length === 0)} fallback={<TvSkeleton appName="__APP_NAME__" />}>
      <div class="tv">
        <header class="tv__header">
          <h1>{bli.index.meta.project || '__APP_NAME__'}</h1>
          {/* The changelog the bundle ships: by itself once after an update. */}
          <TvWhatsNew appId="__APP_ID__" version={import.meta.env.APP_VERSION}
                      published={publishedChangelog({ isLoading: bli.isLoadingIndex(), index: bli.index }, '__APP_ID__')} />
          <Show when={link.state !== 'connected'}>
            <span class="tv__warn">{link.state === 'connecting' ? 'Connecting…' : 'Offline'}</span>
          </Show>
        </header>

        <Shelf title="Scenes" empty="No scenes are published." count={scenes().length}>
          <For each={scenes()} keyed={key}>{(scene) => <MacroScene scene={scene()} />}</For>
        </Shelf>

        <Shelf title="Cameras" empty="No cameras are published." count={cameras().length}>
          <For each={cameras()} keyed={key}>{(camera) => (
            <CameraTile camera={camera()} beside={onCamera(camera())} onOpen={() => setOpen(camera())} />
          )}</For>
        </Shelf>

        {/* How much motion and how many effects: every app offers it, and on
            webOS 5 it is the only reduced-motion switch there is. */}
        <div class="tv__footer">
          <EffectsSetting data-nav="" class="tile tile--small tv__effects" />
        </div>

        <Show when={props.onSignOut}>{(signOut) => <SignOutButton onSignOut={signOut()} appName="__APP_NAME__" />}</Show>

        <Show when={open()} keyed>{(camera) => (
          <CameraView camera={camera} beside={onCamera(camera)} onClose={() => setOpen(null)} />
        )}</Show>
      </div>
    </Show>
  );
}

function Shelf(props: { readonly title: string; readonly empty: string; readonly count: number; readonly children: JSX.Element }): JSX.Element {
  return (
    <section class="tv__shelf">
      <h2>{props.title}</h2>
      <Show when={props.count > 0} fallback={<p class="tv__muted">{props.empty}</p>}>
        <div class="tv__row">{props.children}</div>
      </Show>
    </section>
  );
}

/** `bubble`: drawn over a camera, small. */
type TileOptions = { readonly small?: boolean | undefined; readonly bubble?: boolean | undefined };

/** A MACRO: FIRE, which every macro declares. */
function MacroScene(props: { readonly scene: Resource } & TileOptions): JSX.Element {
  const macro = createMacro(() => props.scene.address);
  return <SceneTile scene={props.scene} small={props.small} bubble={props.bubble} fire={() => macro.fire()} />;
}

/**
 * A BUTTON runs as a scene, with the command it declares: PRESS (a press and
 * its release), else TAP. One that declares neither cannot be run, and is
 * drawn disabled rather than sent a command that matches nothing.
 */
function ButtonScene(props: { readonly scene: Resource } & TileOptions): JSX.Element {
  const button = createButton(() => props.scene.address);
  const fire = (): (() => Promise<unknown>) | undefined => {
    const declared = button.commands.map((c) => c.name);
    if (declared.includes('PRESS')) return () => button.press();
    if (declared.includes('TAP')) return () => button.tap();
    return undefined;
  };
  return <SceneTile scene={props.scene} small={props.small} bubble={props.bubble} fire={fire()} />;
}

/**
 * A scene. It asks first exactly when the installer ticked Confirm for it —
 * never by guess — and says so on the tile, so OK is never a surprise.
 */
function SceneTile(props: { readonly scene: Resource; readonly fire: (() => Promise<unknown>) | undefined } & TileOptions): JSX.Element {
  const confirm = createConfirm(() => props.scene);
  // Visual first: in flight from OK until the gateway answers. A scene has no
  // state to wait for, so its acknowledgement is its confirmation.
  const [running, setRunning] = createSignal(false);
  const run = (fire: () => Promise<unknown>): void => {
    setRunning(true);
    // The SDK rejects on failure, including zero executions. Never a label on
    // the tile: the log says which condition was not met (bli-app:ui §0d).
    fire().catch((error: unknown) => {
      const a = props.scene.address;
      console.warn(`[bli] ${props.scene.name} (${a.area}/${a.zone}/${a.type}/${a.name}): FIRE failed: ${error instanceof Error ? error.message : String(error)}`);
    }).finally(() => setRunning(false));
  };
  return (
    <>
      <button type="button" data-nav="" data-control="scene"
              class={['tile', 'tile--scene', {
                'tile--small': !!props.small,
                'tile--compact': !props.small && isCompact(props.scene),
                'viewer__bubble': !!props.bubble,
              }]}
              disabled={props.fire === undefined}
              data-intent={running() ? '' : undefined} aria-busy={running() ? 'true' : undefined}
              onClick={() => { const fire = props.fire; if (fire) confirm.guard('Run', () => run(fire)); }}>
        <span class="tile__name">{props.scene.name}</span>
      </button>
      <confirm.Question />
    </>
  );
}

/**
 * A light over a camera: its level, and OK switches it — off when it is on,
 * else on to the top of its range (the façade clamps to what it declares).
 * A DIMMER is set with SET LEVEL; one that declares no SET is drawn
 * disabled. In flight until the light reports the level it was asked for.
 */
function DimmerBubble(props: { readonly light: Resource }): JSX.Element {
  const dimmer = createDimmer(() => props.light.address);
  const live = createResourceState(() => props.light.address);
  const confirm = createConfirm(() => props.light);
  const settable = (): boolean => dimmer.commands.some((c) => c.name === 'SET');
  const level = (): number | undefined => dimmer.level.value;
  const on = (): boolean => (level() ?? 0) > 0;
  const moving = (): boolean => inFlight(live.pending, props.light.states, 'SET');
  return (
    <>
      <button type="button" data-nav="" data-control="light" class="tile tile--small viewer__bubble"
              aria-pressed={on() ? 'true' : 'false'} disabled={!settable()}
              data-intent={moving() ? '' : undefined} aria-busy={moving() ? 'true' : undefined}
              onClick={() => {
                const off = on();
                confirm.guard(off ? 'Turn off' : 'Turn on', () => { (off ? dimmer.turnOff() : dimmer.turnOn()).catch(() => undefined); });
              }}>
        <span class="tile__name">{props.light.name}</span>
        <span class="tile__hint">{level() === undefined ? '—' : on() ? `${Math.round(level()!)}%` : 'Off'}</span>
      </button>
      <confirm.Question />
    </>
  );
}

/**
 * A GPIO over a camera: on/off. `kind` says what the installer made it — a
 * light (on the dimmer view) or a plain switch — and so how it is announced;
 * it is operated the same: SET VALUE when declared, else TOGGLE. Its feedback
 * is STATE (the SRT), so a SET is in flight until STATE arrives.
 */
function GpioBubble(props: { readonly gpio: Resource; readonly kind: 'light' | 'switch' }): JSX.Element {
  const gpio = createGpio(() => props.gpio.address);
  const live = createResourceState(() => props.gpio.address);
  const confirm = createConfirm(() => props.gpio);
  const declared = (name: string): boolean => gpio.commands.some((c) => c.name === name);
  const command = (): 'SET' | 'TOGGLE' | undefined => (declared('SET') ? 'SET' : declared('TOGGLE') ? 'TOGGLE' : undefined);
  const on = (): boolean => gpio.state.value === true;
  const moving = (): boolean => { const c = command(); return c !== undefined && inFlight(live.pending, props.gpio.states, c); };
  return (
    <>
      <button type="button" data-nav="" data-control={props.kind} class="tile tile--small viewer__bubble"
              aria-pressed={on() ? 'true' : 'false'} disabled={command() === undefined}
              data-intent={moving() ? '' : undefined} aria-busy={moving() ? 'true' : undefined}
              onClick={() => {
                const next = !on();
                confirm.guard(next ? 'Turn on' : 'Turn off', () => {
                  (command() === 'SET' ? gpio.set(next) : gpio.toggle()).catch(() => undefined);
                });
              }}>
        <span class="tile__name">{props.gpio.name}</span>
        <span class="tile__hint">{gpio.state.value === undefined ? '—' : on() ? 'On' : 'Off'}</span>
      </button>
      <confirm.Question />
    </>
  );
}

/** One move of a shade: its label, what it sends, and which pending command is its own. */
interface Move {
  readonly label: 'Open' | 'Stop' | 'Close';
  readonly command: string;
  readonly send: () => Promise<unknown>;
  readonly mine?: (p: PendingInfo) => boolean;
}

/**
 * A shade over a camera: open, stop and close, each only when declared — a
 * SHADE's RAISE, STOP and LOWER. A GPIO on the shade view has no stop and no
 * position: on is open, off is closed (SET VALUE). A group of buttons with
 * the shade's name over them, never a button holding buttons.
 */
function ShadeBubble(props: { readonly shade: Resource }): JSX.Element {
  const shade = createShade(() => props.shade.address);
  const gpio = createGpio(() => props.shade.address);
  const live = createResourceState(() => props.shade.address);
  const confirm = createConfirm(() => props.shade);
  const moves = createMemo((): Move[] => {
    const declared = new Set(shade.commands.map((c) => c.name));
    if (props.shade.type === 'GPIO') {
      if (!declared.has('SET')) return [];
      return [
        { label: 'Open', command: 'SET', send: () => gpio.set(true), mine: (p) => p.intent['STATE'] === '1' },
        { label: 'Close', command: 'SET', send: () => gpio.set(false), mine: (p) => p.intent['STATE'] === '0' },
      ];
    }
    const all: Move[] = [
      { label: 'Open', command: 'RAISE', send: () => shade.raise() },
      { label: 'Stop', command: 'STOP', send: () => shade.stop() },
      { label: 'Close', command: 'LOWER', send: () => shade.lower() },
    ];
    return all.filter((move) => declared.has(move.command));
  });
  const level = (): number | undefined => (props.shade.type === 'SHADE' ? shade.level.value : undefined);
  return (
    <span class="viewer__bubble bubble__group" role="group" aria-label={props.shade.name} data-control="shade">
      <span class="tile__name">{props.shade.name}</span>
      <Show when={level() !== undefined}><span class="tile__hint">{Math.round(level()!)}%</span></Show>
      <For each={moves()}>{(move) => {
        const moving = (): boolean => inFlight(live.pending, props.shade.states, move.command, move.mine);
        return (
          <button type="button" data-nav="" class="tile tile--small" aria-label={`${move.label} ${props.shade.name}`}
                  data-intent={moving() ? '' : undefined} aria-busy={moving() ? 'true' : undefined}
                  onClick={() => confirm.guard(move.label, () => { move.send().catch(() => undefined); })}>
            {move.label}
          </button>
        );
      }}</For>
      <confirm.Question />
    </span>
  );
}

/** One resource put "On camera view", with the control `bubbleKind` names. */
function Bubble(props: { readonly resource: Resource }): JSX.Element {
  return (
    <Switch>
      <Match when={props.resource.type === 'MACRO'}><MacroScene scene={props.resource} small bubble /></Match>
      <Match when={props.resource.type === 'BUTTON'}><ButtonScene scene={props.resource} small bubble /></Match>
      <Match when={props.resource.type === 'DIMMER'}><DimmerBubble light={props.resource} /></Match>
      <Match when={bubbleKind(props.resource) === 'shade'}><ShadeBubble shade={props.resource} /></Match>
      <Match when={props.resource.type === 'GPIO'}>
        <GpioBubble gpio={props.resource} kind={bubbleKind(props.resource) === 'light' ? 'light' : 'switch'} />
      </Match>
    </Switch>
  );
}

/**
 * The strip of bubbles: over the live picture, or above a still on the
 * shelf. Nothing to offer, no strip. `class` places it (tv.css).
 */
function Bubbles(props: { readonly resources: readonly Resource[]; readonly class: string }): JSX.Element {
  return (
    <Show when={props.resources.length > 0}>
      <div class={props.class}>
        <For each={props.resources} keyed={key}>{(resource) => <Bubble resource={resource()} />}</For>
      </div>
    </Show>
  );
}

/**
 * A still refreshed every few seconds: a TV cannot hold a stream per tile.
 * Only while the page is shown — a TV keeps the app running behind its own
 * screens, and a hidden refresh spends what the app needs when it comes
 * back — and once at once when it does, so the picture is fresh.
 */
export function createTick(ms: number): Accessor<number> {
  const [tick, setTick] = createSignal(0);
  onSettled(() => {
    let id: number | undefined;
    const start = (): void => {
      if (id === undefined) id = window.setInterval(() => setTick((t) => t + 1), ms);
    };
    const stop = (): void => {
      if (id !== undefined) window.clearInterval(id);
      id = undefined;
    };
    const onVisibility = (): void => {
      if (document.hidden) { stop(); return; }
      setTick((t) => t + 1);
      start();
    };
    if (!document.hidden) start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  });
  return tick;
}

/**
 * A camera on the shelf: its still, and above it the bubbles of its zone —
 * a sibling of the still's button, never inside it (a button holding
 * buttons is neither valid nor reachable).
 */
function CameraTile(props: { readonly camera: Resource; readonly beside: readonly Resource[]; readonly onOpen: () => void }): JSX.Element {
  const camera = createCamera(() => props.camera.address);
  const tick = createTick(5000);
  // Broken for this tick only: the next refresh tries again.
  const [brokenAt, setBrokenAt] = createSignal<number | undefined>(undefined);
  return (
    <div class="tv__camera">
      <Bubbles resources={props.beside} class="viewer__bubbles viewer__bubbles--shelf" />
      <button type="button" data-nav="" class="tile tile--camera" onClick={() => props.onOpen()}>
        <Show when={brokenAt() !== tick()} fallback={<span class="tile__empty">No picture</span>}>
          <img class="tile__picture" src={camera.snapshotUrl(tick())} alt="" onError={() => setBrokenAt(tick())} />
        </Show>
        <span class="tile__label">{props.camera.name}</span>
      </button>
    </div>
  );
}

/**
 * One live stream, for the one camera the viewer opened: MJPEG at once, HLS
 * when the camera streams it and it is playing (src/media/LiveCamera.tsx).
 * Full screen, the HLS video also holds off the TV's screen saver, and the
 * keep-awake clip lets go of its decoder.
 *
 * Along the top of the picture, a bubble for each resource the installer put
 * "On camera view" in this camera's zone — the gate over its camera, the
 * garden lights — each operable where it is, with its own hints (Confirm
 * asks first). Close keeps the remote's first focus; up reaches the bubbles.
 */
function CameraView(props: { readonly camera: Resource; readonly beside: readonly Resource[]; readonly onClose: () => void }): JSX.Element {
  const camera = createCamera(() => props.camera.address);
  return (
    <div class="viewer" role="dialog" aria-label={props.camera.name}>
      <LiveCamera camera={camera} class="viewer__picture" />
      <Bubbles resources={props.beside} class="viewer__bubbles" />
      <div class="viewer__bar">
        <span class="viewer__name">{props.camera.name}</span>
        <button type="button" data-nav="" data-nav-default="" data-nav-back="" class="tile tile--small" onClick={() => props.onClose()}>
          Close
        </button>
      </div>
    </div>
  );
}
