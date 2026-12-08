# Recipe: the assistant's chat, and the devices it changed

A plugin rule from an app built on this SDK; nothing here names that app's files. The owner's words (2026-12-07): a message
sent while another runs "must enqueue", and "we must somehow show the widget related to what was changed and to what the
involved devices support ... there are more commands and we should support them when they are available, the same thing
apply to all the resources".

## The rules

1. **A message is never refused because another is running.** `channel.turn()` queues it (engine 1.4.0). Show it in the
   thread at once, marked as waiting from `onWaiting` until `onStart`, and let the user take it back (`channel.cancel`).
2. **A turn means the view it was asked on.** Pass `focus` with every turn: "lights off" typed in the kitchen is about the
   kitchen, even if the user is in the bedroom by the time it runs.
3. **What was changed leads.** `readReply(reply, index).actions` carries the commands that ran. The row's one control is
   the one for that command: a light whose colour was set shows its colour, not its level. If the closed row cannot show
   it, the row starts open. With more than three devices of a kind they stay closed: the card is a summary.
4. **What the device supports is in the open row, for every type.** Read the declaration, never the type name. A
   **setting** is a declared command with exactly one argument whose value the device reports back as a state
   (`SET MODE` / `MODE`, `SET_SHUFFLE` / `SHUFFLE`, `SELECT_INPUT` / `INPUT`), and whose range or choices are known.
5. **Never a control that cannot work.** An undeclared command has none; a choice with no options has no line, not a label
   alone. A one-off action with several arguments (play this album, arm with a code) is not a setting.
6. **State is live, from HIP.** Never draw `params`: that is what was asked, not what the device did.
7. **A slow answer is not a failure.** A newer press that replaces an older one, or a state that passes through another
   value on its way, says nothing. Only the latest press may report that it did not work, judged by the state reached.
8. **A grouped speaker plays what its leader plays.** Read what is playing through `createPlaybackLeader`; volume and the
   buttons stay the speaker's own.
9. **Hints and questions still hold.** A scene asks first when the installer ticked Confirm; unlocking always asks.

## Solid shape

```tsx
const norm = (n: string) => n.trim().toUpperCase().replace(/_/g, ' ');

/** The settings a device declares; `own` are the commands its row draws already, `changed` the ones that just ran. */
function settingsOf(commands: readonly CommandDescriptor[], states: readonly string[], own: readonly string[], changed: readonly string[]) {
  const reported = new Map(states.map((s) => [norm(s), s] as const));
  const found = commands.flatMap((c) => {
    const [param, ...more] = c.parameters;
    if (!c.name || !param || more.length > 0 || own.some((o) => norm(o) === norm(c.name!))) return [];
    const named = /^(?:SET|SELECT) (.+)$/.exec(norm(c.name));
    const state = (named ? reported.get(named[1]!) : undefined) ?? reported.get(norm(param.name));
    const known = param.type === 'bool' || param.values !== undefined || param.optionsFrom !== undefined
      || (param.min !== undefined && param.max !== undefined);
    return state !== undefined && known ? [{ command: c.name, param, state }] : [];
  });
  const ran = (c: string) => changed.some((x) => norm(x) === norm(c));
  return [...found.filter((s) => ran(s.command)), ...found.filter((s) => !ran(s.command))];
}
```

Draw each by its argument: `bool` a switch, a range a slider, choices chips (a list past five). Choices come from
`createParameterOptions(address, param)` under `<Loading>`; the value is the state's; what is sent is the choice verbatim.

A dialog opened from the thread (a colour wheel) is above the chat, and Escape closes the dialog, not the chat under it.

## Verify

With the mock's assistant: two messages in a row both answer, in order; a colour change shows the colour; a fan or a
repeat change opens its row on that control; a device that does not declare a command never shows it.
