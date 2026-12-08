/**
 * The rows of a device-group card (lights, shades, and the same opener for
 * scenes, speakers, cameras, climate), decided by one pure function that the
 * card and its sheet both use.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { deviceGroupRows, createUsage, type GroupDevice } from '../src/deviceGroups.js';

const devices = (...names: string[]): GroupDevice[] => names.map((name) => ({ key: name, name }));
const shape = (rows: ReturnType<typeof deviceGroupRows>) => rows.map((r) => `${r.kind}:${r.label}:${r.members.map((m) => m.name).join('|')}`);

describe('deviceGroupRows', () => {
  it('one device: just it, no All', () => {
    expect(shape(deviceGroupRows(devices('Lamp')))).toEqual(['device:Lamp:Lamp']);
  });

  it('two to four devices: All, then each', () => {
    expect(shape(deviceGroupRows(devices('A', 'B', 'C')))).toEqual(['all:All:A|B|C', 'device:A:A', 'device:B:B', 'device:C:C']);
  });

  it('five or more: All, up to three groups, Others; a partition, largest groups chosen, shown in published order', () => {
    const rows = deviceGroupRows(devices('Kitchen spot 1', 'Hall left', 'Kitchen spot 2', 'Desk lamp 1', 'Kitchen island', 'Hall right', 'Desk lamp 2', 'Sofa', 'Reading', 'Bed', 'Bath'));
    expect(shape(rows)).toEqual([
      'all:All:Kitchen spot 1|Hall left|Kitchen spot 2|Desk lamp 1|Kitchen island|Hall right|Desk lamp 2|Sofa|Reading|Bed|Bath',
      'group:Kitchen:Kitchen spot 1|Kitchen spot 2|Kitchen island',
      'group:Hall:Hall left|Hall right',
      'group:Desk:Desk lamp 1|Desk lamp 2',
      'others:Others:Sofa|Reading|Bed|Bath',
    ]);
    // Each device in exactly one row besides All.
    const counted = rows.slice(1).flatMap((r) => r.members.map((m) => m.key));
    expect(new Set(counted).size).toBe(counted.length);
    expect(counted).toHaveLength(11);
  });

  it('never more than five rows; the smallest groups fold into Others', () => {
    const rows = deviceGroupRows(devices('A 1', 'A 2', 'A 3', 'B 1', 'B 2', 'B 3', 'C 1', 'C 2', 'D 1', 'D 2', 'E 1', 'E 2'));
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(shape(rows).slice(1)).toEqual(['group:A:A 1|A 2|A 3', 'group:B:B 1|B 2|B 3', 'group:C:C 1|C 2', 'others:Others:D 1|D 2|E 1|E 2']);
  });

  it('rows in the installer\'s order, never largest first: the largest groups only win which are kept', () => {
    // Spot (3) is the largest, published after Wall and Desk (2 each): shown third. Tiny (2) is not kept.
    const rows = deviceGroupRows(devices('Wall a', 'Desk a', 'Spot a', 'Spot b', 'Desk b', 'Wall b', 'Spot c', 'Tiny a', 'Tiny b', 'Lone'));
    expect(shape(rows).slice(1)).toEqual([
      'group:Wall:Wall a|Wall b', 'group:Desk:Desk a|Desk b', 'group:Spot:Spot a|Spot b|Spot c', 'others:Others:Tiny a|Tiny b|Lone',
    ]);
  });

  it('four groups when they cover everything: no Others', () => {
    const rows = deviceGroupRows(devices('A 1', 'A 2', 'B 1', 'B 2', 'C 1', 'C 2', 'D 1', 'D 2'));
    expect(shape(rows).slice(1)).toEqual(['group:A:A 1|A 2', 'group:B:B 1|B 2', 'group:C:C 1|C 2', 'group:D:D 1|D 2']);
  });

  it('what is left beside the groups is shown device by device when it fits in the five', () => {
    expect(shape(deviceGroupRows(devices('Sofa left', 'Ceiling', 'Sofa right', 'Window', 'Task'))).slice(1))
      .toEqual(['group:Sofa:Sofa left|Sofa right', 'device:Ceiling:Ceiling', 'device:Window:Window', 'device:Task:Task']);
    // An Others of one is that device.
    expect(shape(deviceGroupRows(devices('A 1', 'A 2', 'B 1', 'B 2', 'C 1', 'C 2', 'Lamp'))).slice(-1)).toEqual(['device:Lamp:Lamp']);
  });

  it('the recipe\'s examples', () => {
    const spots = ['Spot 1', 'Spot 2', 'Spot 3', 'Spot 4', 'Wall left', 'Wall right', 'Pendant 1', 'Pendant 2', 'Pendant 3', 'Strip', 'Floor lamp', 'Desk'];
    expect(shape(deviceGroupRows(devices(...spots))).slice(1).map((r) => r.split(':').slice(0, 2).join(':')))
      .toEqual(['group:Spot', 'group:Wall', 'group:Pendant', 'others:Others']);
    expect(shape(deviceGroupRows(devices('Lamp sofa left', 'Lamp sofa right', 'Lamp window left', 'Lamp desk', 'Lamp desk right'))).slice(1))
      .toEqual(['group:Left:Lamp sofa left|Lamp window left', 'group:Right:Lamp sofa right|Lamp desk right', 'device:Lamp desk:Lamp desk']);
    expect(shape(deviceGroupRows(devices('Ceiling'))) ).toEqual(['device:Ceiling:Ceiling']);
    expect(shape(deviceGroupRows(devices('Ceiling', 'Wall')))).toEqual(['all:All:Ceiling|Wall', 'device:Ceiling:Ceiling', 'device:Wall:Wall']);
  });

  it('the suffix word only when no prefix makes a group of two or more', () => {
    const rows = deviceGroupRows(devices('North spot', 'South spot', 'East wall', 'West wall', 'Floor'));
    expect(shape(rows).slice(1)).toEqual(['group:Spot:North spot|South spot', 'group:Wall:East wall|West wall', 'device:Floor:Floor']);
  });

  it('a prefix group wins over suffix groups even when the suffix would group more', () => {
    const rows = deviceGroupRows(devices('Kitchen a', 'Kitchen b', 'X spot', 'Y spot', 'Z spot'));
    expect(shape(rows).slice(1)).toEqual(['group:Kitchen:Kitchen a|Kitchen b', 'device:X spot:X spot', 'device:Y spot:Y spot', 'device:Z spot:Z spot']);
  });

  it('compares words case- and accent-insensitively; labels the word as first written, first letter capitalised', () => {
    const rows = deviceGroupRows(devices('salón techo', 'Salon pie', 'SALÓN mesa', 'Cocina', 'Baño', 'Pasillo', 'Patio'));
    expect(shape(rows)[1]).toBe('group:Salón:salón techo|Salon pie|SALÓN mesa');
  });

  it('a word is a run of letters and digits: punctuation does not split a group', () => {
    const rows = deviceGroupRows(devices('Wall, left', 'Wall right', 'Desk', 'Floor', 'Shelf', 'Bed'));
    expect(shape(rows)[1]).toBe('group:Wall:Wall, left|Wall right');
  });

  it('digits and punctuation never form a group: "Spot 1", "Spot 2" group under Spot, never under 1', () => {
    const rows = deviceGroupRows(devices('Spot 1', 'Spot 2', 'Lamp 1', 'Lamp 2', 'Fan', '- 3', '- 4'));
    expect(shape(rows)).toEqual([
      'all:All:Spot 1|Spot 2|Lamp 1|Lamp 2|Fan|- 3|- 4',
      'group:Spot:Spot 1|Spot 2',
      'group:Lamp:Lamp 1|Lamp 2',
      'others:Others:Fan|- 3|- 4',
    ]);
    // And no suffix group out of the numbers either.
    expect(shape(deviceGroupRows(devices('A 1', 'B 1', 'C 1', 'D 2', 'E 2')))[1]).toBe('device:A 1:A 1');
  });

  it('a word every device shares is All, not a group: the next dimension decides', () => {
    const rows = deviceGroupRows(devices('Light north', 'Light south', 'Light east', 'Light hall west', 'Light hall east', 'Light porch'));
    // "Light" holds everyone, so it is dropped; no other prefix groups, so the suffix decides.
    expect(shape(rows)).toEqual([
      'all:All:Light north|Light south|Light east|Light hall west|Light hall east|Light porch',
      'group:East:Light east|Light hall east',
      'others:Others:Light north|Light south|Light hall west|Light porch',
    ]);
  });

  it('rows carry keys of their own: a group named Others never collides with Others', () => {
    const rows = deviceGroupRows(devices('Others 1', 'Others 2', 'Lamp', 'Desk', 'Bed', 'Sofa', 'Fan'));
    expect(rows.map((r) => r.key)).toEqual(['all', 'group:others', 'others']);
    expect(deviceGroupRows(devices('Floor', 'Bed', 'Sofa', 'Desk', 'Porch')).map((r) => r.key)).toEqual(['all', 'device:0', 'device:1', 'device:2', 'others']);
  });

  it('no groups: All, the three most used, shown in published order, then Others', () => {
    const usage = (key: string) => ({ Sofa: 5, Desk: 9, Bed: 1 } as Record<string, number>)[key] ?? 0;
    const rows = deviceGroupRows(devices('Floor', 'Bed', 'Sofa', 'Desk', 'Porch'), { usage });
    expect(shape(rows)).toEqual(['all:All:Floor|Bed|Sofa|Desk|Porch', 'device:Bed:Bed', 'device:Sofa:Sofa', 'device:Desk:Desk', 'others:Others:Floor|Porch']);
  });

  it('no groups and no history: the installer order', () => {
    const rows = deviceGroupRows(devices('Floor', 'Bed', 'Sofa', 'Desk', 'Porch'));
    expect(shape(rows).slice(1)).toEqual(['device:Floor:Floor', 'device:Bed:Bed', 'device:Sofa:Sofa', 'others:Others:Desk|Porch']);
  });
});

describe('createUsage: this device\'s own press counts', () => {
  afterEach(() => localStorage.clear());

  it('counts presses per app, kept in localStorage under the app id', () => {
    const usage = createUsage('my-app');
    usage.record('Sofa');
    usage.record('Sofa');
    expect(usage.count('Sofa')).toBe(2);
    expect(createUsage('my-app').count('Sofa')).toBe(2);
    expect(createUsage('other-app').count('Sofa')).toBe(0);
  });

  it('a storage that refuses or holds garbage throws nothing, and the page keeps its counts in memory', () => {
    localStorage.setItem('bli-usage:my-app', '{not json');
    expect(createUsage('my-app').count('Sofa')).toBe(0);
    const refusing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    const usage = createUsage('my-app', refusing);
    expect(usage.count('Sofa')).toBe(0);
    expect(() => usage.record('Sofa')).not.toThrow();
    // Kept in memory for the page: the panel carries on counting.
    usage.record('Sofa');
    expect(usage.count('Sofa')).toBe(2);
  });
});
