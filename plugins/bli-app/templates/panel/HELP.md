# __APP_NAME__

<!--
  The help for the people who install and use this app: not for the developer.
  No build, code or repository notes here; those stay in README.md.
  The bundle ships this file as help.<hash>.md and names it in blapp.json
  ("help"); the gateway publishes its address and links it in its admin
  page. Replace every line in angle brackets, and delete a
  section that does not apply (the TV one, for an app no TV runs).
-->

## What it is

<One paragraph: what the screen shows, what a person can do with it (or that
it has no buttons and sends nothing), and where it runs: a TV with its remote,
a computer, a tablet, a phone.>

**Effects**, at the foot of the page, sets how much motion the app draws:
**Auto** follows the device (and steps down by itself on a slow one),
**Full** always draws everything, **Reduced** keeps only quiet fades. It
applies to every app on this gateway in this browser.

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

Sign in with a user of the gateway. <Request access, if the app offers it: who
grants it.> <Keep me signed in, if offered: what it remembers and where.>

To sign out: <the control, or the gesture and where it does not work>.

## What it follows

<One line per kind of resource: which of its states the app shows, and the
rule, in plain words. For example: a light's brightness from its level; a
shade's position; a thermostat's setpoint and temperature.>

## On a TV

- The app keeps the TV's screen saver away while it is open.
- After an update, the app shows what changed once; it is always one press
  away under **What's new**.
- To close the app, press **Back** <or how else>.
