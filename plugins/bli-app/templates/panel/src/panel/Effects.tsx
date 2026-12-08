/**
 * Effects: Auto, Full or Reduced — the app's own switch for how much motion
 * and how many effects it draws. In every app: on an LG webOS 5 TV (Chrome
 * 68, no prefers-reduced-motion) it is the only reduced-motion switch there
 * is.
 *
 *   Auto     the tier the device measured, the system's motion setting
 *   Full     the top tier, pinned: the person chose it here
 *   Reduced  the low tier, reduced motion
 *
 * The SDK keeps it once for the browser, so every app on the gateway
 * follows it, and rewrites data-tier, data-motion and data-effects on <html>
 * when it changes (styles.css, "Rendering tiers", draws what each means).
 *
 * One button that cycles, not a <select>: OK, a click and a tap all change
 * it, and press feedback comes with it.
 */

import { omit } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { createDeviceProfile, type EffectsOverride } from '@khimo/bli-app';

const NEXT: Readonly<Record<EffectsOverride, EffectsOverride>> = { auto: 'full', full: 'reduced', reduced: 'auto' };
const LABEL: Readonly<Record<EffectsOverride, string>> = { auto: 'Auto', full: 'Full', reduced: 'Reduced' };

/** Any button attribute passes through: the TV adds `data-nav` and its tile class. */
export function EffectsSetting(props: JSX.ButtonHTMLAttributes<HTMLButtonElement> & { 'data-nav'?: string }): JSX.Element {
  const device = createDeviceProfile();
  // Every attribute but the class, which joins the setting's own.
  const rest = omit(props, 'class');
  return (
    <button type="button" {...rest} class={['effects', props.class]}
            aria-label={`Effects: ${LABEL[device.override]}. Change`}
            onClick={() => device.setOverride(NEXT[device.override])}>
      Effects · {LABEL[device.override]}
    </button>
  );
}
