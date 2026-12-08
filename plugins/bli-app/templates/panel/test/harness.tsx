/**
 * What the panel's tests share: the SDK's in-process gateway
 * (`createMockBli`: the real live state and commands over a mock socket),
 * Solid's `mount`/`cleanup`/`settle`/`waitFor` from the SDK's `./mock`, and
 * Testing Library's DOM queries.
 *
 *     const mock = mountMock(() => <Panel />);            // the demo house, seeded
 *     fireEvent.click(await screen.findByRole('button', { name: /Lamp/ }));
 *     await settle();                                      // a command's promise settles
 *     mock.assertCommand(LAMP, 'ON');
 *
 * A Solid write is drawn at the next flush. A browser runs the microtasks
 * (and so Solid's flush) after every event it dispatches, before the next
 * one: so this `fireEvent` flushes after each dispatch. What a command's
 * promise settles later needs `await settle()`, or a `findBy*` / `waitFor`
 * on what it draws. A push through the mock (`pushState`) is drawn before it
 * returns.
 */

import { flush } from 'solid-js';
import type { JSX } from '@solidjs/web';
import { fireEvent as domFireEvent } from '@testing-library/dom';
import { createMockBli, mount, type MockBli, type MockBliOptions } from '@khimo/bli-app/mock';

import { DOCUMENT, INITIAL } from '../src/demoHouse.js';

export { cleanup, mount, settle, waitFor } from '@khimo/bli-app/mock';
export type { MockBli } from '@khimo/bli-app/mock';
export { screen, within } from '@testing-library/dom';

type FireEvent = typeof domFireEvent;
const flushed = <A extends unknown[], R>(fire: (...args: A) => R) => (...args: A): R => { const result = fire(...args); flush(); return result; };
/** Testing Library's `fireEvent`, with Solid flushed after each dispatch, as a browser does between events. */
export const fireEvent: FireEvent = Object.assign(
  flushed(domFireEvent as (...args: Parameters<FireEvent>) => boolean),
  Object.fromEntries(Object.entries(domFireEvent).map(([name, fire]) => [name, flushed(fire as (...args: unknown[]) => boolean)])),
) as unknown as FireEvent;

/** Mount `child` over a fresh mock gateway (the demo house unless told otherwise); the test holds the gateway. */
export function mountMock(child: () => JSX.Element, options: MockBliOptions = { publishing: DOCUMENT, initialState: INITIAL as never }): MockBli {
  const mock = createMockBli(options);
  const Child = child;
  mount(() => <mock.Provider><Child /></mock.Provider>);
  return mock;
}
