# Recipe: a device-group card shows at most five rows, and opens its full list the same way as every other

A card for one kind of device in a room (lights, shades, and the same opener
for scenes, speakers, cameras and climate) never lists more than five rows,
and every such card opens its full list the same way. The rule is implemented
once, in the template's `src/deviceGroups.ts` (`deviceGroupRows`,
`createUsage`), with its test in `test/deviceGroups.test.ts`. Use it; never
write a rule of your own beside it. The summary is in `bli-app:ui`
§11c; this is the worked version.

## The rows of a card

1. **One pure function decides a card's rows, and the card and its sheet
   both read its answer.** Compute it once for the room and hand the same
   result to the card, the sheet and anything that sizes the card (a bento
   span). Two calls at two moments disagree as soon as the inputs move.
2. **At most five rows, All included.**

   | devices | rows |
   |---|---|
   | 0 | none |
   | 1 | that device alone, no All |
   | 2-4 | All + each device |
   | 5+ | All + up to 3 groups + Others; 4 groups when they cover every device (no Others) |
   | 5+, no group at all | All + the 3 most used + Others |

   What is left beside the groups is shown as rows of its own when they fit
   in the five, so an Others of one device is that device, with its own
   name and control.
3. **The rows are a partition.** Every device is in exactly one row (All
   aside); a row's control moves exactly its members. Overlapping groups
   ("Blackout left" in Blackout and in Left) never happen.
4. **One dimension per card.** Devices whose **first** word is identical
   form a group; only when that yields no group of two or more, devices
   whose **last** word is identical; only when neither does, the most used.
   Never two dimensions on one card. The largest groups win, ties by
   published order; the rest fold into Others. Rows are shown in the
   published order of their first member, never largest first (the size
   decides only which groups are kept), Others last; each group's members
   are in published order.
5. **No language knowledge.** No stop-word list, no dictionary, no
   translation: names are compared, never understood. A word is a run of
   letters and digits ("left," and "left" are one word), compared case- and
   accent-insensitively ("Salón" and "salon" are one word); a group is
   labelled by its word as first written, first letter capitalised. Only
   structural filters:
   - a word with no letter (digits, punctuation) never forms a group:
     "Spot 1", "Spot 2", "Spot 3" are the group **Spot**, never **1**;
   - a group needs two members or more;
   - a word every device shares is All, not a group: "Lamp sofa", "Lamp
     desk" … all starting with "Lamp" fall through to the last word.
6. **A row has a kind**: `all`, `group`, `device` or `others`, and a key of
   its own (`all`, `others`, `group:<word>`, `device:<published index>`).
   Draw and key by those, never by the label: a group literally named "Others" is still a
   group, and the words All and Others on screen come from the app's
   translations.

## Most used

7. **"Most used" is not published**, so it is this device's own count of
   presses on each device's own control (not on All, a group or Others):
   `createUsage(appId)`, kept in `localStorage` under `bli-usage:<appId>`,
   namespaced because every app installed on one gateway shares one origin.
   A storage that refuses or holds something unreadable never throws: the
   counts are kept in memory for the page and the panel carries on. Count against the device's full address (`addressKey`),
   never its name alone.
8. **Chosen when the room opens, stable while it is open.** A press counts
   for next time; a row never moves under a finger or under the remote's
   focus. The three are shown in published order; with no history, they are
   the installer's first three.
9. **No published hint expresses a priority.** The hints are `confirm`,
   `compact`, `cam`, `onDimmerView`, `onShadeView`, `onThermostatView`,
   `onScenesView` and `notOnScenesView`; none says which device matters
   more, so none is read for the rows. Never repurpose one (`compact` is a
   presentation, not a rank). FIXME: if the gateway ever publishes a
   priority, it outranks names and counts.

## One opener for every group card

10. **The card's header (icon, title, status line) is the one button that
    opens the full list**, in the app's standard sheet with its standard
    dialog motion (it grows from the header and closes back to it). The
    header shows the number of devices and the same `›` a row that opens
    something shows elsewhere: a hint, `aria-hidden`, never a focus stop of
    its own.
11. **The header is a sibling of the card's actions, never a wrapper.** A
    button inside a button is invalid and unreachable with a remote; a card
    whose header line holds an action (an alarm's Arm) keeps that action
    beside the opener.
12. **A group row's name opens the sheet at that row's section** (the
    group's heading, Others, or the device) and moves the focus there; the
    row's control stays a control. No timer: scroll once the section is on
    the page (`onSettled`, or `flush()` then scroll).
13. **The sheet is sectioned by the same rows:** a group under its label,
    Others under the app's word, devices shown alone as one flat run without
    a heading. With 2-4 devices the sheet is one flat list.
14. **No opener where there is nothing to open.** A card that already shows
    every member in full (one thermostat, one alarm, the room's speakers),
    or one drawn where no sheet can open (a quick panel over the house),
    keeps a plain header. The room's scenes open only when there are more
    than 10 (below).
15. **Remote and accessibility:** the header is one focus stop, first in the
    card; the D-pad then follows the rows top to bottom, name then control.
    Press feedback as on every control. Its label says what it opens, with
    the count and the room ("All 9 lights in Living room").
16. **No separate "Each X (n)" chip:** the header is the one way to the full
    list.

## The scenes card: up to 10, otherwise ›

The owner's rule: "we show as much as possible, otherwise >, without
grouping", then "add up to 10 scenes".

17. **Up to 10 scene buttons at every viewport, in published order, never
    grouped**, in as many rows as they need (five rows of two on a phone).
    The count never depends on layout.
18. **With more than 10, the header is the group cards' opener**: icon,
    title, the count of every scene and the `›`, one focus stop, opening the
    standard sheet with the dialog motion. The sheet lists every scene, each
    its normal button with its Confirm hint and press feedback. No "More"
    tile.
19. **With 10 or fewer, or where no sheet can open** (a quick panel),
    every scene is drawn and the header is plain.
20. **Remote:** the header is first in the card: Up from the first scene
    lands on it, Down returns, Back closes the sheet onto the header.

Only the room's scenes: speakers, climate and the alarm keep a plain header.

## In Solid

The rows are a memo over the room's published devices: they follow a new
document revision, and the press counts are read when the memo runs — a
count is not a signal, so a press never re-runs it and nothing moves while
the room is open.

```tsx
import { createMemo, For, Show, type JSX } from 'solid-js';
import { addressKey, type Resource, type ZoneAddress } from '@khimo/bli-app/core';
import { useBli } from '@khimo/bli-app';
import { createUsage, deviceGroupRows, type GroupRow } from '../deviceGroups.js';

const usage = createUsage('__APP_ID__');
type Device = Resource & { readonly key: string };

export function LightsCard(props: { readonly zone: ZoneAddress; readonly roomName: string; readonly onOpen: (section?: string) => void }): JSX.Element {
  const bli = useBli();
  const devices = createMemo((): Device[] => bli.index.resourcesOf(props.zone)
    .filter((r) => r.type === 'DIMMER' && !r.hide)
    .map((r) => ({ ...r, key: addressKey(r.address) })));
  const rows = createMemo(() => deviceGroupRows(devices(), { usage: usage.count }));

  return (
    <section class="card">
      <Show when={devices().length > 0}>
        {/* The one opener: a sibling of the card's actions, never a wrapper. */}
        <button type="button" class="card__header" onClick={() => props.onOpen()}
                aria-label={`All ${devices().length} lights in ${props.roomName}`}>
          <span class="card__title">Lights</span>
          <span class="card__count">{devices().length}</span>
          <span class="card__more" aria-hidden="true">›</span>
        </button>
      </Show>
      <For each={rows()}>{(row) => <GroupRowView row={row} onOpen={props.onOpen} />}</For>
    </section>
  );
}

function GroupRowView(props: { readonly row: GroupRow<Device>; readonly onOpen: (section?: string) => void }): JSX.Element {
  // Draw by the kind; the label of a group or a device is published text.
  const label = () => (props.row.kind === 'all' ? 'All' : props.row.kind === 'others' ? 'Others' : props.row.label);
  return (
    <div class="card__row">
      <Show when={props.row.kind === 'group' || props.row.kind === 'others'} fallback={<span class="card__name">{label()}</span>}>
        <button type="button" class="card__name" onClick={() => props.onOpen(label())}>{label()}</button>
      </Show>
      {/* The row's control moves exactly props.row.members; a device's own control records the press:
          usage.record(device.key) — never on All, a group or Others. */}
    </div>
  );
}
```

The sheet is the app's own (neither template ships one): open it from
`onOpen`, with the dialog motion of `references/recipes/motion-and-tiers.md`,
sectioned by the same `rows()`.

## Examples (invented names), as `deviceGroupRows` answers them

| devices | rows |
|---|---|
| Ceiling | Ceiling |
| Ceiling, Wall | All · Ceiling · Wall |
| Sofa left, Ceiling, Sofa right, Window, Task | All · **Sofa** (2) · Ceiling · Window · Task |
| Spot 1-4, Wall left, Wall right, Pendant 1-3, Strip, Floor lamp, Desk | All · **Spot** (4) · **Wall** (2) · **Pendant** (3) · **Others** (3) |
| Lamp sofa left, Lamp sofa right, Lamp window left, Lamp desk, Lamp desk right | All · **Left** (2) · **Right** (2) · Lamp desk |
| Ceiling, Wall, Floor, Desk, Shelf (Desk pressed most) | All · Ceiling · Wall · Desk · **Others** (2) |

Check every card in masonry and bento, at the smallest viewport (390×844),
and the D-pad travel on a TV.
