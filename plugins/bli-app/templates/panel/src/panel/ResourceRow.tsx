/**
 * One resource: what it is, what it is doing, and what can be done to it.
 *
 * This is the pattern to grow: **the generic branch is the contract, not a
 * placeholder.** A resource whose type this panel has never heard of still
 * shows every declared state and runs every declared command. Add typed
 * branches above it as you learn what a family should look like; never make
 * the generic one unreachable.
 *
 * A Solid component runs once: everything below reads `props.resource` and
 * the SDK's getters where they are drawn, so each binding follows its own
 * field and nothing else re-runs.
 */

import { createMemo, createSignal, For, Show } from 'solid-js';
import { Portal, type JSX } from '@solidjs/web';
import {
  useBli,
  createComputedState,
  createResourceCommand,
  createResourceState,
  type CommandDescriptor,
  type Resource,
} from '@khimo/bli-app';

import { asksFirst } from '../hints.js';
import { Browse } from './Browse.jsx';

export function ResourceRow(props: {
  readonly resource: Resource;
  readonly open: boolean;
  readonly onToggle: () => void;
}): JSX.Element {
  const { index } = useBli();
  const address = () => props.resource.address;
  /*
   * `index.commandsOf` is where the COMMANDS come from — the publishing
   * `Resource` carries `states`, `queries` and `capabilities`, but a command
   * is a DESCRIPTOR (name, label, parameters, steps) built from the document,
   * because a published command may be a bare name or a compound with delays.
   */
  const commands = createMemo(() => index.commandsOf(address()));
  const states = createMemo(() => index.statesOf(address()));
  const view = createResourceState(address);
  const computed = createComputedState(address);
  const command = createResourceCommand(address);
  // Visual first: a command is IN FLIGHT from the press until the gateway
  // answers, and after that for as long as the state it asked for has not
  // arrived (its intent). A command with no intent — a momentary STANDBY or
  // FIRE — is done at the acknowledgement; drawing it busy until the overlay
  // window ends would breathe for half a minute over nothing.
  const inFlight = (name: string | undefined): boolean =>
    name !== undefined &&
    command.pending.some((p) => p.command === name && (p.phase === 'sent' || Object.keys(p.intent).length > 0));
  // The installer's Confirm hint: then every command asks first. Never by
  // guess — a resource asks exactly when its published hint says so.
  const confirm = () => asksFirst(props.resource);
  const [asking, setAsking] = createSignal<{ name: string; label: string } | null>(null);
  // The SDK rejects on failure, INCLUDING `e OK c <msg> 0`, which is zero
  // executions and therefore a failure. Swallow it silently and the panel
  // reports success it did not have: lastError draws it.
  const run = (name: string): void => { void command.send(name).catch(() => undefined); };
  const press = (descriptor: CommandDescriptor): void => {
    if (confirm()) setAsking({ name: descriptor.name!, label: descriptor.label ?? descriptor.name! });
    else run(descriptor.name!);
  };

  return (
    <div class={['row', { 'row--open': props.open, 'is-pending': view.isPending, 'is-stale': view.isStale }]}>
      <button type="button" class="row__head" aria-expanded={props.open ? 'true' : 'false'} onClick={() => props.onToggle()}>
        <span class="row__text">
          <span class="row__name">{props.resource.name}</span>
          <span class="row__type">{props.resource.type}</span>
        </span>
        {/* Only a chip you can ACT on survives as a chip. */}
        <Show when={computed().values['ONLINE'] === false}><span class="chip chip--bad">offline</span></Show>
      </button>

      <Show when={props.open}>
        <div class="row__body">
          <Show when={command.lastError}>{(error) => <p class="banner">{error().message}</p>}</Show>

          <table class="states">
            <tbody>
              <For each={states()}>{(state) => (
                <tr>
                  {/* The technical view: a raw name belongs HERE and nowhere on a face. */}
                  <td class="mono">{state.name}</td>
                  <td class="mono" data-bli-status={view.fields[state.name]?.status ?? 'unknown'}>
                    {view.fields[state.name]?.value === undefined ? '—' : String(view.fields[state.name]?.value)}
                  </td>
                </tr>
              )}</For>
              <Show when={states().length === 0}>
                <tr><td colspan={2} class="muted">No states declared.</td></tr>
              </Show>
            </tbody>
          </table>

          <div class="row__commands">
            <For each={commands()}>{(descriptor) => (
              <button
                type="button"
                class="button button--small"
                // Drawn at once, quietly; done is drawn only when confirmed.
                data-intent={inFlight(descriptor.name) ? '' : undefined}
                aria-busy={inFlight(descriptor.name) ? 'true' : undefined}
                // A control with no name cannot be sent. Disabled, not hopeful.
                disabled={descriptor.name === undefined || descriptor.parameters.length > 0}
                title={descriptor.parameters.length > 0
                  ? `Takes ${descriptor.parameters.map((parameter) => parameter.name).join(', ')} — build a control for it`
                  : undefined}
                onClick={() => press(descriptor)}
              >
                {descriptor.label ?? descriptor.name}
                <Show when={descriptor.compound}><span class="chip">×{descriptor.steps.length}</span></Show>
              </button>
            )}</For>
            <Show when={commands().length === 0}><p class="muted">No commands declared.</p></Show>
          </div>

          {/* Content: tabs, search and Play, from the SDK's browseTabs. A
              resource with no tab (anything but a RENDERER that can browse)
              draws nothing. */}
          <Browse address={props.resource.address} />
        </div>
      </Show>

      {/* A modal is position: fixed, so it goes to document.body: inside the
          row, the row's transform (.is-pending) or opacity (.is-stale) would
          make it the sheet's containing block, and overflow: hidden clip it. */}
      <Show when={asking()}>{(question) => (
        <Portal mount={document.body}>
          <div class="sheet" role="dialog" aria-modal="true" aria-label={`${question().label} ${props.resource.name}?`}
               onClick={(event) => { if (event.target === event.currentTarget) setAsking(null); }}>
            <div class="sheet__card">
              <h2>{question().label} {props.resource.name}?</h2>
              <p class="muted">The installer asked for this one to be confirmed.</p>
              <div class="sheet__actions">
                <button type="button" class="button button--quiet" data-nav-back data-nav-default onClick={() => setAsking(null)}>Cancel</button>
                {/* The answer goes at the press: the intent within the frame. */}
                <button type="button" class="button" onClick={() => { const { name } = question(); setAsking(null); run(name); }}>
                  {question().label}
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}</Show>
    </div>
  );
}
