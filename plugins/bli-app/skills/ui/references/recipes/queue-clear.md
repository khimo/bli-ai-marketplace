# Recipe: a queue offers Clear when the product declares it

## The rule

1. **Every view of a play queue offers Clear exactly when the product
   declares a way to empty it.** Read it from the play queue:
   `createPlayqueue(() => props.address).canClear`, a tracked getter that is
   true for `CLEAR` on an SRT RENDERER and `Playqueue clean` on a B&O
   NetworkLink product (the AV renderer driver's spelling). Never branch on
   the type name; send with `queue.clear()`, which picks the declared
   spelling.
2. **A product that follows another plays the leader's queue and is refused
   every edit**: Clear is disabled there, as the rows are, and its label
   names the queue it would clear (`queue.following`, `queue.leader`).
3. **It asks first.** Emptying a queue cannot be undone, and it is a command
   the app adds (no installer hint asks for it): Cancel holds focus and is
   Back, the action is below it. Record the question as an app rule beside
   the installer's hints (the README's "App rules on top of the published
   hints").
4. **Never guess the result.** The acknowledgement says the product
   accepted CLEAR, not that the queue is empty: do not empty the list
   optimistically. The control is in flight (`data-intent`, `aria-busy`;
   never `disabled`, which would drop the remote's focus) from the confirm
   until the product's `PLAYQUEUE_VERSION` moves (`queue.version`), and the
   re-read shows what it did. A product that publishes no version is done
   at the acknowledgement, and its queue is read again. A refusal says so in
   words ("The queue was not cleared.").
5. **Press feedback and the remote** as for every control: a real
   `<button>` in the queue's toolbar, outside the list's `<Loading>` and
   `<Errored>` boundaries (it must not wait for the list).

```tsx
const queue = createPlayqueue(() => props.address);
const [clearing, setClearing] = createSignal<string | undefined>(); // the version it was asked at
const inFlight = () => clearing() !== undefined && queue.version === clearing();

<Show when={queue.canClear}>
  <button type="button" class="button" data-intent={inFlight() ? 'pending' : undefined}
          aria-busy={inFlight() ? 'true' : undefined}
          aria-disabled={queue.following ? 'true' : undefined}
          onClick={() => {
            if (queue.following) return;
            void ask('Clear the queue?').then(async (yes) => {
              if (!yes) return;
              setClearing(queue.version ?? '');
              try { await queue.clear(); } catch { setClearing(undefined); say('The queue was not cleared.'); }
              if (queue.version === undefined) setClearing(undefined);
            });
          }}>
    Clear
  </button>
</Show>
```

`ask` and `say` are the app's own question and notice. Read every getter
where it is drawn (`queue.version`, `queue.following`), never into a local
first.

FIXME: a product that acknowledges CLEAR and never moves its version keeps
the control in flight while the view is open; no capture shows one doing
that. bli-mockup bumps the version after CLEAR on an SRT product and does
not implement `Playqueue clean`.
