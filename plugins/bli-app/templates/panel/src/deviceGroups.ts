/**
 * The rows of a device-group card: lights, shades, and the same opener for
 * scenes, speakers, cameras and climate. One pure function decides them, and
 * the card and its sheet's sections both use it, so the two never disagree.
 *
 *   1 device      just it, no All
 *   2-4 devices   All, then each
 *   5 or more     All, up to three groups, then Others (four groups when they
 *                 cover everything); no groups found: All, the three most
 *                 used, then Others. An Others of one is shown by its name.
 *
 * At most five rows, All included. What is left beside the groups is shown
 * device by device when it fits in the five, else as one Others. The rows
 * after All are a PARTITION: each device is in exactly one. One dimension per
 * card: groups by the first word of the names first; by the last word only
 * if no first word makes a group of two or more; the most used only if
 * neither does. The largest groups are chosen (ties: published order), and
 * the rows are shown in the installer's (published) order of their first
 * member, never largest first, Others last. Both are the owner's rule
 * (confirmed 2026-12-01): every leftover that fits in the five is a row of
 * its own (five devices with one pair: All, the pair, the other three), and
 * Others appears only when they do not fit.
 *
 * Words are compared, never understood: no stop words, no language. A word
 * is a run of letters and digits; two names share one when it is identical
 * ignoring case and accents ("Salón", "salon"); the group is labelled by the
 * word as first written, its first letter capitalised.
 * Only structure filters: a group needs two or more members, a word every
 * device shares is All and not a group, and a word with no letter (digits,
 * punctuation) never makes one — "Spot 1" and "Spot 2" group under Spot,
 * never under 1.
 *
 * "Most used" is never published: it is this device's own count of presses
 * (createUsage, in localStorage under the app's id, in memory for the page
 * when the storage refuses). Decide the rows when the
 * room opens and keep them while it is open, so nothing reshuffles under the
 * focus; with no history, the installer's order. The SDK knows no published
 * priority hint (hints.ts lists the ones it knows); were one published, it
 * would outrank names and counts.
 *
 * The card's header (icon, title, status line) opens the whole list in the
 * app's sheet, with the dialog motion, the count and a `›`; a group row's
 * name opens the sheet at that section. No "Each X (n)" chip.
 */

export interface GroupDevice {
  /** Stable for the device: its address, as text. */
  readonly key: string;
  /** As published. */
  readonly name: string;
}

export interface GroupRow<T extends GroupDevice = GroupDevice> {
  readonly kind: 'all' | 'group' | 'others' | 'device';
  /**
   * The row's own key: `all`, `others`, `group:<word>` (compared form) or
   * `device:<published index>`. A group literally named "Others" never
   * collides with Others.
   */
  readonly key: string;
  /** "All", the shared word, "Others", or the device's own name. All and Others are the app's to translate (by kind). */
  readonly label: string;
  /** In published order. */
  readonly members: readonly T[];
}

export interface GroupOptions {
  /** This device's presses of each device (createUsage().count); none: the installer's order. */
  readonly usage?: (key: string) => number;
}

const MAX_ROWS = 5;
/** Runs of letters and digits: punctuation and spaces separate words. Unicode property escapes: Chrome 64. */
const words = (name: string): string[] => name.match(/[\p{L}\p{N}]+/gu) ?? [];
/** Identical ignoring case and accents: the word as it is compared. */
const fold = (word: string): string => word.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** A word with no letter (a number) names no group. */
const LETTER = /\p{L}/u;
const capitalised = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

interface Found<T> { readonly key: string; readonly label: string; readonly members: T[]; readonly first: number }

/** Devices grouped by one word of their name: two or more, never everyone; ranked largest first (ties: published order) to choose which are kept, never to order the rows. */
function groupsBy<T extends GroupDevice>(devices: readonly T[], word: (name: string) => string | undefined): Found<T>[] {
  const by = new Map<string, Found<T>>();
  devices.forEach((device, at) => {
    const w = word(device.name);
    if (w === undefined || !LETTER.test(w)) return;
    const key = fold(w);
    const group = by.get(key) ?? { key, label: capitalised(w), members: [], first: at };
    group.members.push(device);
    by.set(key, group);
  });
  // Two or more, and not everyone: a group holding every device is All.
  return [...by.values()].filter((g) => g.members.length >= 2 && g.members.length < devices.length)
    .sort((a, b) => b.members.length - a.members.length || a.first - b.first);
}

export function deviceGroupRows<T extends GroupDevice>(devices: readonly T[], options: GroupOptions = {}): GroupRow<T>[] {
  const index = new Map(devices.map((device, at) => [device, at] as const));
  const one = (device: T): GroupRow<T> => ({ kind: 'device', key: `device:${index.get(device)!}`, label: device.name, members: [device] });
  if (devices.length === 0) return [];
  if (devices.length === 1) return [one(devices[0]!)];
  const all: GroupRow<T> = { kind: 'all', key: 'all', label: 'All', members: devices };
  if (devices.length < MAX_ROWS) return [all, ...devices.map(one)];

  /** The chosen rows in the published order of their first member, then what is left: each device when it fits, else Others. */
  const finish = (chosen: GroupRow<T>[]): GroupRow<T>[] => {
    const taken = new Set<T>();
    for (const row of chosen) for (const d of row.members) taken.add(d);
    const left = devices.filter((d) => !taken.has(d));
    const fits = 1 + chosen.length + left.length <= MAX_ROWS;
    const rows = fits ? [...chosen, ...left.map(one)] : chosen;
    rows.sort((a, b) => index.get(a.members[0]!)! - index.get(b.members[0]!)!);
    if (!fits) rows.push(left.length === 1 ? one(left[0]!) : { kind: 'others', key: 'others', label: 'Others', members: left });
    return [all, ...rows];
  };

  const prefix = groupsBy(devices, (name) => words(name)[0]);
  const found = prefix.length > 0 ? prefix : groupsBy(devices, (name) => { const w = words(name); return w.length > 1 ? w[w.length - 1] : undefined; });
  if (found.length > 0) {
    const four = found.slice(0, MAX_ROWS - 1);
    const covered = four.reduce((n, g) => n + g.members.length, 0) === devices.length;
    const chosen = covered ? four : found.slice(0, MAX_ROWS - 2);
    // Members in published order, as the sheet lists them. No flatMap: it is Chrome 69.
    return finish(chosen.map((g): GroupRow<T> => ({ kind: 'group', key: `group:${g.key}`, label: g.label, members: devices.filter((d) => g.members.includes(d)) })));
  }

  // No groups: the three most used (the installer's first three with no history), shown in published order.
  const usage = options.usage ?? (() => 0);
  const ranked = devices.map((device, at) => ({ device, at, count: usage(device.key) }))
    .sort((a, b) => b.count - a.count || a.at - b.at)
    .slice(0, MAX_ROWS - 2);
  return finish(ranked.map((r) => one(r.device)));
}

/** Where the counts are kept: localStorage, or a stand-in (a test's, a browser that has none). */
export interface UsageStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * This device's own press counts for one app, kept in `localStorage` under
 * `bli-usage:<appId>`. A storage that refuses, or holds something unreadable,
 * never throws: the counts are then kept in memory for the page. A count is a
 * nicety, never a failure.
 */
export function createUsage(appId: string, storage: UsageStorage | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): { count(key: string): number; record(key: string): void } {
  const name = `bli-usage:${appId}`;
  // What this page counted, and whether the storage has refused: then memory is the record.
  let memory: Record<string, number> | undefined;
  const read = (): Record<string, number> => {
    if (memory !== undefined) return memory;
    try {
      const parsed: unknown = JSON.parse(storage?.getItem(name) ?? '{}');
      return parsed !== null && typeof parsed === 'object' ? parsed as Record<string, number> : {};
    } catch {
      return {};
    }
  };
  return {
    count: (key) => { const n = read()[key]; return typeof n === 'number' && Number.isFinite(n) ? n : 0; },
    record: (key) => {
      const counts = { ...read() };
      counts[key] = (typeof counts[key] === 'number' ? counts[key]! : 0) + 1;
      if (memory !== undefined) { memory = counts; return; }
      try {
        if (storage === undefined) throw new Error('no storage');
        storage.setItem(name, JSON.stringify(counts));
      } catch {
        memory = counts;
      }
    },
  };
}
