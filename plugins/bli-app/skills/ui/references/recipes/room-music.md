# Recipe: a room's music, every renderer at once

## The rule

1. **A room shows every renderer it holds, at once, and all of them look the
   same.** No primary, no hero, no switch, tab or carousel: every renderer
   is one row with its cover (a glyph without art, a power glyph while
   off), its name (always: with several renderers in a room the name is
   what tells them apart), what it plays, a playing mark, play/pause (or
   turn on while off) and a volume. A renderer idle or in standby stays in
   its row, quiet (dimmed, its name and state still readable), never
   hidden.
2. **What it plays is never empty.** Title · artist; else the published
   source it plays; else "Playing" while it plays; else its state ("Not
   playing", "Off"). A renderer can report Play with no metadata and no
   source a panel can resolve; a line built only from title and source is
   then blank, and next to a text fallback in the cover the row says
   nothing at all.
3. **One component, every density.** The room screen and a room summary's
   popup use the same list of the same rows. Two implementations drift.
4. **Every control comes from what the product declares**, resolved per
   product, never from its type name: a `RENDERER` and a NetworkLink `AV
   renderer` spell play, pause and volume differently, and one that
   declares none of them has that control disabled, not a guessed command.
   `createRenderer(address)` resolves them from the declarations.
5. **Pressing a row's cover or name opens that renderer's Now playing.** The
   play button and the volume stay separate targets in the same row. Each
   row carries its own shared-element keys (cover, title, play button,
   keyed by that product's address), so the renderer pressed is the one
   whose elements travel into Now playing (`motion-and-tiers.md`). From a
   popup, the remote's default focus lands on the row the person came for;
   remote order is the rows top to bottom, each row left to right.
6. **A room summary shows what plays as ONE chip**, whatever the count: the
   covers of every music playing stacked like avatars (the front one on
   top, each later one partly behind it, a thin ring in the chip's colour
   between them so each edge reads; a glyph where there is no art, never a
   separate "Playing" chip), the front one's title, and a quiet "+N" for
   the others. "+N" rather than a second line: a chip one remote target
   tall would set a second line at about half size, unreadable across a
   room. Which music appears: a follower playing a leader in the same room
   is folded into it (key by the playback leader the SDK resolves,
   `createPlaybackLeader(address).leader`, or `playbackLeaderOf` outside a
   component, never by comparing titles), and what is shown is read from
   that leader; a follower whose leader is in another room stands for that
   music here. One focus stop; pressing it opens the room's list, focus on
   the front one's row. Nothing playing: one quiet music bubble.
7. **It degrades by width, measured, never overflowing.** Measure the room
   left on the summary once the other bubbles are counted (a
   `ResizeObserver`, Chrome 64+, started in `onSettled` and disconnected in
   the cleanup it returns): the whole title; else the title shortened to a
   minimum; else the stack alone; else at most three covers and "+N". Never
   scroll the chip out of sight, never push another bubble off. A pure
   function decides from the measured widths, so it is unit-tested;
   screenshots at several widths confirm it. Keep a few pixels free: widths
   are fractional on a scaled screen.
8. **Covers arrive and leave with the motion vocabulary**
   (`motion-and-tiers.md`): the enter motion on arrival; on leaving, kept in
   the stack until its exit animation's `onfinish`; a short crossfade on the
   low tier or with reduced motion.
9. **A square too small for a name shows a glyph.** A source name set in
   type in a thumbnail is cut to a few letters ("REND…"): use an icon when
   there is no art; keep the name only where it fits.

```tsx
/** One row per renderer; the same component in the room and in the summary's popup. */
function RendererRow(props: { readonly address: ResourceAddress }): JSX.Element {
  const renderer = createRenderer(() => props.address);
  // Read every getter where it is drawn: a copy would never update.
  return (
    <li class="music-row" data-quiet={renderer.player?.isPlaying ? undefined : ''}>
      <button type="button" class="music-row__open" aria-label={`Now playing on ${props.address.name}`}
              onClick={() => openNowPlaying(props.address)}>
        <Artwork class="music-row__cover" src={renderer.player?.art.value} fallback={<MusicGlyph />} />
        <span class="music-row__name">{props.address.name}</span>
        <span class="music-row__line">{nowPlayingLine(renderer)}</span>
      </button>
      {/* play/pause and volume: separate targets, each from what this product declares
          (renderer.player undefined, or renderer.volume.canSet false: that control disabled) */}
    </li>
  );
}
```

`Artwork` is the templates' image with a fallback; `nowPlayingLine` (rule
2's fallbacks: `player.details`, the published source, "Playing", the
state; a pure function, unit-tested), `MusicGlyph` and `openNowPlaying` are
the app's own.
