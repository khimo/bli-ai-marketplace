# __APP_NAME__

<!--
  The help for the people who install and use this app: not for the developer.
  No build, code or repository notes here; those stay in README.md.
  The bundle ships this file as help.<hash>.md and names it in blapp.json
  ("help"); the gateway publishes its address and links it in its admin
  page. Replace every line in angle brackets, and delete what does not apply.
-->

## What it is

<One paragraph: what the screen shows and what a viewer can do with it (or
that it has no buttons and sends nothing).> It is made for a TV and its
remote: the arrows move, **OK** presses, **Back** closes what is open. It
runs on LG webOS 5 TVs and newer, and in any browser.

## Which bundle

<When there is one bundle, say so in a line. When there are several, a table:>

| File | Suits | Size |
|---|---|---|
| `__APP_ID__-<version>.blapp` | <the devices it is made for> | <MB> |

## Install it

1. Open the gateway's admin panel and go to **Interfaces → Custom apps**.
2. Press **+** and choose the `.blapp` file.
3. The app opens at `http://<gateway address>/apps/__APP_ID__/`.

Installing a newer version of the same app replaces it and keeps its place.

## Create the resources

The app shows what the gateway's project holds. Create these, with these names
(case does not matter); a resource that is missing is <what the app shows
instead>.

| Zone | Name | Type | What it is in the app |
|---|---|---|---|
| <zone> | <name> | <type, e.g. DIMMER> | <what it does here> |

<Traps worth knowing, for example: give every resource its own address; two
resources on one address share one state and move together.>

## Sign in and sign out

The first time, the TV shows a sign-in screen, with **Request access**
already selected:

- **Request access** asks the gateway for an account for this TV. Then press
  the button on the gateway itself, within the time the screen gives; the
  TV is signed in once the gateway accepts it. Nobody needs to type.
- Or go up to the user name and password, type them with the TV's on-screen
  keyboard (OK on a field opens it), and press **Sign in**.

**Keep me signed in** is on: the TV stays signed in, also after the TV or the
gateway restarts. Turn it off on a TV that should ask every time.

To sign out: select the **Sign out** mark in the corner and press OK, then
confirm. Back cancels.

## What it follows

<One line per kind of resource: which of its states the app shows, and the
rule, in plain words. For example: a light's brightness from its level; a
shade's position; a thermostat's setpoint and temperature.>

## On a TV

- **Open it with the remote's Home Control button.** In the gateway's admin
  panel, open the TV's product and choose this app in its **Install Home
  Control app** setting; only apps made for a remote are listed there. The
  remote's Home Control button then opens it.
- **Not in that list after an update?** On older gateway firmware an app that
  became remote-ready in an update may stay unlisted: remove it under
  **Interfaces → Custom apps** and install the same file again.
- **The screen saver stays away** while the app is open, so it can be left
  on the screen.
- **After an update**, the app shows what changed, once; it is always one
  press away under **What's new**. OK or Back closes it.
- **Effects**, at the foot of the screen, sets how much motion the app
  draws: **Auto** follows the TV (and steps down by itself if it is slow),
  **Full** always draws everything, **Reduced** keeps only quiet fades. On
  this TV it is the only motion setting there is. OK changes it.
- **To leave the app**, press **Back** on its main screen <or how else>.
