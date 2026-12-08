/**
 * Press feedback: every control that fires an action shows it was pressed —
 * a subtle, brief shift (the stylesheet draws it), never a bounce.
 *
 * Driven by events rather than `:active`, because `:active` is unreliable on
 * touch and does not exist for a TV remote: a control gets `is-pressed` on
 * pointerdown, and on OK (Enter, keyCode 13 — webOS sends key "Unidentified")
 * while it has focus; it loses it on pointerup / pointercancel anywhere, on
 * keyup, and when it loses focus itself. Listeners sit on the document, so every
 * control, now and later, is covered.
 *
 * Every root calls it: `App` (so the sign-in and terms screens have it) and
 * `Panel` (so the demo and the tests, which mount `Panel` alone, have it). It
 * installs once however many call it, and stays until the last one leaves.
 *
 * Works on Chrome 68 (webOS 5): pointer events are Chrome 55, `closest` 41.
 *
 * The only exception is the developer's written request, recorded in the
 * README's "App rules on top of the design defaults" — and the verifiers
 * then skip the controls it names.
 */

import { createEffect, createMemo, type Accessor } from 'solid-js';

export const PRESSED = 'is-pressed';

/** What counts as a control that fires an action. */
const CONTROL = 'button, [role="button"], a[href], [data-nav], input[type="button"], input[type="submit"]';

function controlOf(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest(CONTROL);
  if (!(el instanceof HTMLElement)) return null;
  if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  return el;
}

const isOk = (event: KeyboardEvent): boolean => event.keyCode === 13 || event.key === 'Enter';

let users = 0;
let uninstall: (() => void) | null = null;

function install(): () => void {
  const held = new Set<HTMLElement>();
  const press = (el: HTMLElement | null): void => {
    if (!el) return;
    el.classList.add(PRESSED);
    held.add(el);
  };
  const release = (): void => {
    for (const el of held) el.classList.remove(PRESSED);
    held.clear();
  };
  const onPointerDown = (event: PointerEvent): void => press(controlOf(event.target));
  const onKeyDown = (event: KeyboardEvent): void => {
    if (isOk(event) && !event.repeat) press(controlOf(document.activeElement));
  };
  const onKeyUp = (event: KeyboardEvent): void => { if (isOk(event)) release(); };
  // Only the control that loses focus lets go: a mousedown on one control
  // moves focus off another, and that focusout must not release the press
  // that caused it.
  const onFocusOut = (event: FocusEvent): void => {
    for (const el of held) {
      if (event.target instanceof Node && el.contains(event.target)) {
        el.classList.remove(PRESSED);
        held.delete(el);
      }
    }
  };
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.addEventListener('keydown', onKeyDown, true);
  document.addEventListener('keyup', onKeyUp, true);
  document.addEventListener('focusout', onFocusOut, true);
  return () => {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('pointerup', release, true);
    document.removeEventListener('pointercancel', release, true);
    document.removeEventListener('keydown', onKeyDown, true);
    document.removeEventListener('keyup', onKeyUp, true);
    document.removeEventListener('focusout', onFocusOut, true);
    release();
  };
}

/**
 * Call in every root (App and Panel), under its owner; the listeners are
 * shared and go with the last root. `active` (default on) switches this
 * root's share on and off.
 */
export function createPressFeedback(active: Accessor<boolean> = () => true): void {
  const on = createMemo(() => !!active());
  createEffect(on, (isOn) => {
    if (!isOn) return undefined;
    if (users++ === 0) uninstall = install();
    return () => {
      if (--users === 0 && uninstall) {
        uninstall();
        uninstall = null;
      }
    };
  });
}
