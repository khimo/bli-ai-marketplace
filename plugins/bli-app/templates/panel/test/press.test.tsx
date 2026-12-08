/**
 * Press feedback: every control that fires an action shows that it was
 * pressed — subtly, briefly — for a pointer, a finger and a TV remote alike.
 * Touch `:active` is unreliable and a remote has none at all, so the pressed
 * state is a class driven by events: pointerdown/up/cancel, and Enter (OK on
 * a remote, keyCode 13) down/up on the focused control.
 */

// @vitest-environment jsdom

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { flush as flushSolid } from 'solid-js';
import { render as renderInto, type JSX } from '@solidjs/web';

import { PRESSED, createPressFeedback } from '../src/press.js';
import { cleanup, fireEvent, screen, settle as drain } from './harness.js';

// The demo (src/demo.tsx) mounts its own root, which no cleanup() knows of: its
// `start` hands back the dispose, kept here, so each test unmounts it. A root
// left mounted keeps observing the page after the run (a TV app's focus helper
// does), into the teardown. The roots a test unmounts itself are kept the same way.
const roots: Array<() => void> = [];
/** Rendered into a fresh element in the body (or `container`), with a way to unmount just this one. */
function render(child: () => JSX.Element, options: { container?: HTMLElement } = {}): { container: HTMLElement; unmount(): void } {
  const container = options.container ?? document.body.appendChild(document.createElement('div'));
  const dispose = renderInto(child, container);
  roots.push(dispose);
  flushSolid();
  return { container, unmount: () => { const at = roots.indexOf(dispose); if (at >= 0) roots.splice(at, 1); dispose(); flushSolid(); } };
}

afterEach(() => {
  for (const dispose of roots.splice(0)) dispose();
  flushSolid();
  document.getElementById('root')?.remove();
  cleanup();
});
// The demo mounts the Panel, which in a TV app is driven by the remote: its
// focus helper asks the frame for focus, which jsdom does not implement (it
// logs an error on every render). A browser has it.
beforeAll(() => { window.focus = () => undefined; });

function App(props: { off?: boolean }): JSX.Element {
  createPressFeedback(() => !props.off);
  return (
    <div>
      <button type="button">Run</button>
      <div role="button" tabindex={0}>Tile</div>
      <p>Text</p>
    </div>
  );
}

const button = () => document.querySelector('button')!;

/**
 * A kiosk — an app with nothing to press — is declared in writing in the
 * README, under "App rules on top of the design defaults":
 *   - **the app** · `kiosk` · <what it shows>
 *     > "<their words>" — <who>, <YYYY-MM-DD>
 * Its demo then has no control to press.
 */
const README = path.resolve(import.meta.dirname, '../README.md');
// The README's own examples sit in an HTML comment: they declare nothing.
const KIOSK = existsSync(README)
  && /^[-*]\s+\*\*the app\*\*\s*·\s*`kiosk`.*\n\s*>\s*["“]/im.test(readFileSync(README, 'utf8').replace(/<!--[\s\S]*?-->/g, ''));

describe('press feedback', () => {
  it('a pointer press marks the control pressed until it is released', () => {
    render(() => <App />);
    fireEvent.pointerDown(button());
    expect(button().classList.contains(PRESSED)).toBe(true);
    fireEvent.pointerUp(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it('releasing anywhere, or a cancelled touch, clears it', () => {
    render(() => <App />);
    fireEvent.pointerDown(button());
    fireEvent.pointerUp(document.body);
    expect(button().classList.contains(PRESSED)).toBe(false);
    fireEvent.pointerDown(button());
    fireEvent.pointerCancel(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it('OK on a remote (Enter, keyCode 13) presses the focused control; keyup releases it', () => {
    render(() => <App />);
    button().focus();
    fireEvent.keyDown(button(), { key: 'Enter', keyCode: 13 });
    expect(button().classList.contains(PRESSED)).toBe(true);
    fireEvent.keyUp(button(), { key: 'Enter', keyCode: 13 });
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it('webOS sends key "Unidentified": keyCode 13 alone is OK', () => {
    render(() => <App />);
    button().focus();
    fireEvent.keyDown(button(), { key: 'Unidentified', keyCode: 13 });
    expect(button().classList.contains(PRESSED)).toBe(true);
  });

  it('losing focus while held clears it', () => {
    render(() => <App />);
    button().focus();
    fireEvent.keyDown(button(), { key: 'Enter', keyCode: 13 });
    // A browser fires blur and then focusout (React's Testing Library fired both for one blur; the DOM one fires one).
    fireEvent.blur(button());
    fireEvent.focusOut(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it('a press that moves focus away from another control stays pressed', () => {
    // Found by bli-app:verify in Chromium: a mousedown focuses the button, so the
    // control focused before it fires focusout — which must not release the
    // control being pressed.
    render(() => <App />);
    const tile = document.querySelector<HTMLElement>('[role="button"]')!;
    tile.focus();
    fireEvent.pointerDown(button());
    button().focus(); // what the browser does on mousedown
    expect(button().classList.contains(PRESSED)).toBe(true);
  });

  it('any role=button counts; plain text does not', () => {
    render(() => <App />);
    const tile = document.querySelector('[role="button"]')!;
    fireEvent.pointerDown(tile);
    expect(tile.classList.contains(PRESSED)).toBe(true);
    const text = document.querySelector('p')!;
    fireEvent.pointerDown(text);
    expect(text.classList.contains(PRESSED)).toBe(false);
  });

  it('a disabled control shows no press', () => {
    render(() => <App />);
    button().disabled = true;
    fireEvent.pointerDown(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it('switched off, or unmounted, it listens to nothing', () => {
    const { unmount } = render(() => <App off />);
    fireEvent.pointerDown(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
    unmount();
  });
});

describe('every entry point has it', () => {
  it('two roots that both call it install it once: one leaving does not switch it off', () => {
    const second = render(() => <App />);
    render(() => <App />, { container: document.body.appendChild(document.createElement('div')) });
    second.unmount();
    fireEvent.pointerDown(button());
    expect(button().classList.contains(PRESSED)).toBe(true);
    fireEvent.pointerUp(button());
    expect(button().classList.contains(PRESSED)).toBe(false);
  });

  it.skipIf(KIOSK)('the demo (src/demo.tsx, which mounts <Panel> with no App around it) shows a press', async () => {
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'root';
    const { start } = await import('../src/demo.js');
    roots.push(start(root));
    await drain();
    const control = (await screen.findAllByRole('button'))[0]!;
    fireEvent.pointerDown(control);
    expect(control.classList.contains(PRESSED)).toBe(true);
    fireEvent.pointerUp(control);
  });

  it.skipIf(KIOSK)('the demo is unmounted after its test: nothing of it is left on the page', () => {
    expect(document.getElementById('root')).toBeNull();
    expect(document.body.childElementCount).toBe(0);
  });
});
