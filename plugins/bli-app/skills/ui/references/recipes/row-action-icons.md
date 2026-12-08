# Recipe: a row's own action is an icon from its shortcuts' family

Approved by the owner of a TV app after "OPEN ▶ queue" on a browse row read
as three things to press.

## The rule

1. **A row's own action is shown with an icon from the same family as its
   shortcut buttons, never a word beside icons.** A row that plays (a track,
   a station) shows ▶; a row that opens (an album, a playlist, an artist)
   shows ›. The round shortcut buttons beside it (▶ play all, add to the
   queue) stay as they are.
2. **The mark is a hint, not a control**: decorative (`aria-hidden`; the
   row's own accessible name says the action: "Play X", "Open X"), smaller
   than the shortcut icons and in the row's muted ink (brighter while the
   row has focus), never focusable. On a TV only the row and the round
   buttons take focus.
3. **No visible words on rows** for the action; remove the words' catalogue
   keys from every language once nothing uses them.

```tsx
<For each={items()}>{(item) => (
  <button type="button" class="row" aria-label={`${opens(item) ? 'Open' : 'Play'} ${item.name}`}
          onClick={() => (opens(item) ? open(item) : play(item))}>
    <span class="row__name">{item.name}</span>
    <span class="row__mark" aria-hidden="true">{opens(item) ? '›' : '▶'}</span>
  </button>
)}</For>
```

`opens(item)` is the app's own test of whether an item is a container it
browses into (an album, a playlist) rather than something it plays. With a
`keyed` function on the `<For>`, the callback receives accessors instead:
`item().name`.
