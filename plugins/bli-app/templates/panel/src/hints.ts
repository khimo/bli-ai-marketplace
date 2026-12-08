/**
 * The installer's presentation hints, read the way the gateway's own apps
 * read them — the app's DEFAULT for every resource.
 *
 * In the admin (Interfaces → a zone → "Options / Hints") an installer ticks,
 * per scene (MACRO) or BUTTON: Confirm, Compact, On scenes view, On camera
 * view, On dimmer view, On shade view, On thermostat view. The publishing
 * document carries them as `hints` on the resource, and the SDK normalises
 * them onto `Resource.hints`: every key present, a missing one `false`.
 *
 *   confirm           Confirm             ask before running it
 *   compact           Compact             the compact presentation, where the app has one
 *   notOnScenesView   On scenes view      (inverted: ticked = absent) — MACRO and BUTTON are
 *                                         on the scenes view unless this is set
 *   onScenesView      On scenes view      the GPIO form: off the scenes view unless set
 *   cam               On camera view      offered alongside the cameras (a gate beside its camera)
 *   onDimmerView      On dimmer view      offered with the lights
 *   onShadeView       On shade view       offered with the shades
 *   onThermostatView  On thermostat view  offered with the climate
 *
 * The app follows them unless its author asked otherwise for a named
 * resource — and then the README's "App rules on top of the published hints"
 * says so. Never infer one: a scene is not dangerous because of its name, and
 * a stand-in picked by the app does not inherit another's hint.
 */

import type { Resource } from '@khimo/bli-app';

/** Running it asks first: exactly when the installer ticked Confirm. */
export const asksFirst = (resource: Resource): boolean => resource.hints.confirm;

/** The compact presentation, where the app has one. */
export const isCompact = (resource: Resource): boolean => resource.hints.compact;

/** On the scenes view: scenes and buttons unless taken off it; anything else only when put on it. */
export function onScenesView(resource: Resource): boolean {
  if (resource.type === 'MACRO' || resource.type === 'BUTTON') return !resource.hints.notOnScenesView;
  return resource.hints.onScenesView;
}

/** Offered alongside the cameras. */
export const onCameraView = (resource: Resource): boolean => resource.hints.cam;
export const onDimmerView = (resource: Resource): boolean => resource.hints.onDimmerView;
export const onShadeView = (resource: Resource): boolean => resource.hints.onShadeView;
export const onThermostatView = (resource: Resource): boolean => resource.hints.onThermostatView;
