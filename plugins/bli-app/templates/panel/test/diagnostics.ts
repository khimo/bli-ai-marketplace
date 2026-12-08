/**
 * Every test runs on Solid's development build (vitest.config.ts), and any
 * diagnostic it prints fails the test that printed it.
 *
 * A Solid dev diagnostic is a real defect or a real cost (the repair guide,
 * solid-js/skills/reactivity-diagnostics/SKILL.md): STRICT_READ_UNTRACKED is
 * a value read once that never updates, REACTIVE_WRITE_IN_OWNED_SCOPE a write
 * where none belongs. They print to the console and nothing else notices, so
 * the suite notices: the console is watched, by code, never by location (the
 * report names the component that called the primitive, not the primitive).
 */
import { afterEach, beforeEach } from 'vitest';

/** How the runtime starts every report: `[STRICT_READ_UNTRACKED] ...`. */
const DIAGNOSTIC = /^\[([A-Z][A-Z0-9_]{4,})\]/;

let seen: string[] = [];
const original = { warn: console.warn, error: console.error };

function watch(kind: 'warn' | 'error') {
  return (...args: unknown[]): void => {
    const first = typeof args[0] === 'string' ? args[0] : '';
    const code = DIAGNOSTIC.exec(first)?.[1];
    // The runtime's footer lines (what it means, the repair guide) repeat the code: count the report once.
    if (code !== undefined && !/^\[[A-Z0-9_]+\] (what it means|agent repair guide)/.test(first)) seen.push(first.split('\n')[0]!);
    original[kind](...args);
  };
}

beforeEach(() => {
  seen = [];
  console.warn = watch('warn');
  console.error = watch('error');
});

afterEach(() => {
  console.warn = original.warn;
  console.error = original.error;
  const found = seen;
  seen = [];
  if (found.length > 0) {
    throw new Error(`Solid printed ${found.length} development diagnostic(s):\n  ${[...new Set(found)].join('\n  ')}`);
  }
});
