/**
 * __APP_NAME__
 *
 * Everything on screen comes from HIP and `/blgwpservices.json`. Nothing else
 * is reachable once this is installed — see the `bli-app:rules` skill.
 *
 * `Panel` is exported separately from `App` so the demo harness and the tests
 * can mount the real thing over the SDK's mock session without the session
 * plumbing. Never let the demo render its own copies: then it tests the copies.
 *
 * A Solid component runs once. Every value below is read where it is drawn
 * (`bli.index.areas`, `link.state`), never copied into a local first.
 */

import { createSignal, For, Show } from 'solid-js';
import type { JSX } from '@solidjs/web';
import {
  createConnection, createProductGroups, isStandaloneProvider, useBli, type Resource, type ResourceAddress,
} from '@khimo/bli-app';
import { BliApp, useSession } from '@khimo/bli-app/auth';

import { ResourceRow } from './panel/ResourceRow.jsx';
import { SignOutButton } from './panel/SignOut.jsx';
import { WhatsNew } from './panel/WhatsNew.jsx';
import { publishedChangelog } from './whatsNew.js';
import { Empty } from './panel/shared.jsx';
import { PanelSkeleton } from './panel/Skeleton.jsx';
import { EffectsSetting } from './panel/Effects.jsx';
import { createDivergingFollowers } from './panel/groups.js';
import { createPressFeedback } from './press.js';

export function App(): JSX.Element {
  // Every control that fires an action shows it was pressed (styles.css).
  createPressFeedback();
  // Connection, sign-in, terms and live state. Everything this does is
  // mandatory, identical in every panel, and fails in ways nobody can
  // diagnose — so the SDK does it.
  return (
    <BliApp
      deviceName="__APP_ID__"
      // From the session check until the first publishing document is in:
      // the panel's own frame, never a blank screen or a lone spinner.
      fallback={<PanelSkeleton />}
    >
      <SignedIn />
    </BliApp>
  );
}

/** The panel, with the session's sign-out. Only inside BliApp is there a session. */
function SignedIn(): JSX.Element {
  const session = useSession();
  return <Panel onSignOut={() => { session.auth.signOut().catch(() => undefined); }} />;
}

const sameAddress = (a: ResourceAddress, b: ResourceAddress): boolean =>
  a.area === b.area && a.zone === b.zone && a.type === b.type && a.name === b.name;

/**
 * `onSignOut` puts the sign-out mark in the app bar. Every app has one unless
 * its author asked for none: then stop passing it, and say so in the README.
 */
export function Panel(props: { readonly onSignOut?: () => void }): JSX.Element {
  // Here too, not only in App: the demo and the tests mount Panel alone.
  createPressFeedback();
  const bli = useBli();
  const link = createConnection();
  const [selected, setSelected] = createSignal<ResourceAddress | null>(null);
  /*
   * A product group is shown through its master: followers are hidden, except
   * one playing something of its own right now — at that moment it is a
   * product in its own right. Live, so the list follows it.
   */
  const groups = createProductGroups();
  const diverging = createDivergingFollowers(groups);
  // Not a hidden resource, and not a standalone CONTENT_PROVIDER: a catalogue
  // is not a device, and is reached only through a RENDERER's content search.
  const shown = (resources: readonly Resource[]): Resource[] =>
    groups().hideFollowers(resources.filter((resource) => !resource.hide && !isStandaloneProvider(resource)), {
      keep: (resource) => diverging().has(resource.address),
    });
  const isOpen = (resource: Resource): boolean => {
    const at = selected();
    return at !== null && sameAddress(at, resource.address);
  };

  return (
    // BliApp waits for the first document, for at most two seconds: past that
    // the panel mounts while it still loads, and draws the same skeleton.
    <Show when={!(bli.isLoadingIndex() && bli.index.areas.length === 0)} fallback={<PanelSkeleton />}>
      <div class="shell">
        <header class="appbar">
          <h1>{bli.index.meta.project || '__APP_NAME__'}</h1>
          <Show
            when={link.state === 'connected'}
            // Drawn, not written: only when it is NOT fine does it say what it is.
            fallback={
              <button type="button" class="appbar__subtitle appbar__subtitle--warn" onClick={() => void link.retry()}>
                {link.state === 'connecting' ? 'Connecting…' : `${link.state} · retry`}
              </button>
            }
          >
            <span class="appbar__subtitle">{bli.index.meta.type} · {bli.index.meta.fwversion}</span>
          </Show>
          {/* What changed in an update, once, and the whole changelog on demand. */}
          <WhatsNew appId="__APP_ID__" version={import.meta.env.APP_VERSION}
                    published={publishedChangelog({ isLoading: bli.isLoadingIndex(), index: bli.index }, '__APP_ID__')} />
          <Show when={props.onSignOut}>{(signOut) => <SignOutButton onSignOut={signOut()} />}</Show>
        </header>

        <main class="columns">
          <Show when={bli.indexError()}>{(error) => <p class="banner">The publishing document failed: {error().message}</p>}</Show>

          <Show
            when={bli.index.areas.length > 0}
            fallback={<Empty title="Nothing published" hint="The gateway's project has no areas. An installer configures those." />}
          >
            <For each={bli.index.areas}>{(area) => (
              <For each={area.zones}>{(zone) => (
                <section class="zone">
                  <h2>
                    {bli.index.areas.length > 1 ? `${area.name} / ${zone.name}` : zone.name}
                    <Show when={zone.special}><span class="chip">global</span></Show>
                  </h2>
                  <Show
                    when={shown(zone.resources).length > 0}
                    // The em dash is reserved for a reading you do not have. A
                    // fact you DO hold is a sentence.
                    fallback={<p class="muted">No resources.</p>}
                  >
                    <div class="zone__rows">
                      <For each={shown(zone.resources)}>{(resource) => (
                        <ResourceRow
                          resource={resource}
                          open={isOpen(resource)}
                          onToggle={() => setSelected(isOpen(resource) ? null : resource.address)}
                        />
                      )}</For>
                    </div>
                  </Show>
                </section>
              )}</For>
            )}</For>
          </Show>

          {/* How much motion and how many effects: every app offers it. */}
          <footer class="footer">
            <EffectsSetting />
          </footer>
        </main>
      </div>
    </Show>
  );
}
