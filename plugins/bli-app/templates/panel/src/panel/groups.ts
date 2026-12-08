/**
 * Which product-group followers are playing something of their own, live.
 *
 * A follower is hidden by default (`groups.hideFollowers`). One that has a
 * multiroom experience of its own and is not following its master is let
 * through while that lasts; an idle follower stays hidden. The answer reads
 * live state, so it is a derivation: the memo re-runs when a follower or its
 * master moves, and the answer (compared as text) changes only when a
 * follower leaves or rejoins its master.
 */

import { createMemo, type Accessor } from 'solid-js';
import {
  useBli, isFollowing, multiroomSourceOf, type ProductGroups, type ResourceAddress,
} from '@khimo/bli-app';

const keyOf = (a: ResourceAddress): string => JSON.stringify([a.area, a.zone, a.type, a.name]);

export interface Diverging { has(address: ResourceAddress): boolean }

export function createDivergingFollowers(groups: Accessor<ProductGroups>): Accessor<Diverging> {
  const { store } = useBli().resources.context;
  // The followers playing on their own, as one string: equal by value, so a
  // field that moves without changing the answer wakes nothing downstream.
  // No flatMap: it is Chrome 69, and the build lowers syntax, never an API.
  const joined = createMemo(() => {
    const out: string[] = [];
    for (const group of groups().groups) {
      for (const follower of group.followers) {
        const own = store.view(follower.address);
        if (multiroomSourceOf(own) !== undefined && !isFollowing(own, store.view(group.master.address))) out.push(keyOf(follower.address));
      }
    }
    return out.join('\n');
  });
  return createMemo(() => {
    const set = new Set(joined().split('\n').filter(Boolean));
    return { has: (address: ResourceAddress) => set.has(keyOf(address)) };
  });
}
