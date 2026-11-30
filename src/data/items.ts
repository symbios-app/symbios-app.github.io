// Eén plek voor volglijst, waarschuwingen en maatregelen, waar ze ook staan:
//   - zonder account in deze browser (local.ts);
//   - met account in Supabase, van jezelf of van een groep (remote/account.ts).
// Items die nog in de browser staan blijven zichtbaar (gemarkeerd) tot ze naar het account zijn overgezet.
import { useMemo } from 'react';
import {
  addMeasure, addThreshold, followed, measures as localMeasures, removeMeasure, removeThreshold, thresholds as localThresholds, toggleFollow,
  type Followed, type Threshold,
} from './local';
import {
  account, addRemoteFollow, addRemoteMeasure, addRemoteThreshold, moveRemote, removeRemote, type Stamp,
} from './remote/account';
import type { Measure } from './types';

export type Owned = { local: boolean } & Stamp;
export type ThresholdItem = Threshold & Owned;
export type MeasureItem = Measure & { ref: string } & Owned;
export type FollowItem = Followed & { id: string } & Owned;

const LOCAL: Stamp = { groupId: null, updatedBy: null, updatedAt: '' };
export const signedIn = () => account.get().status === 'in';

export function useThresholdItems(): ThresholdItem[] {
  const local = localThresholds.use();
  const remote = account.use().thresholds;
  return useMemo(() => [...local.map((t) => ({ ...t, ...LOCAL, local: true })), ...remote.map((t) => ({ ...t, local: false }))], [local, remote]);
}

export function useMeasureItems(ref: string): MeasureItem[] {
  const local = localMeasures.use()[ref];
  const remote = account.use().measures;
  return useMemo(() => [
    ...(local ?? []).map((m) => ({ ...m, ref, ...LOCAL, local: true })),
    ...remote.filter((m) => m.ref === ref).map((m) => ({ ...m, local: false })),
  ].sort((a, b) => a.date.localeCompare(b.date)), [local, remote, ref]);
}

export function useFollowItems(): FollowItem[] {
  const local = followed.use();
  const remote = account.use().follows;
  return useMemo(() => [
    ...local.map((f) => ({ ...f, id: `lokaal:${f.ref}`, ...LOCAL, local: true })),
    ...remote.map((f) => ({ ...f, local: false })),
  ], [local, remote]);
}

/** Eén regel per gebied (ook als je het zelf én als groep volgt). */
export function useFollowedAreas(): Followed[] {
  const items = useFollowItems();
  return useMemo(() => {
    const seen = new Map<string, Followed>();
    for (const f of items) if (!seen.has(f.ref)) seen.set(f.ref, { ref: f.ref, name: f.name });
    return [...seen.values()];
  }, [items]);
}

// ─── Wijzigen. Met account gaat alles naar Supabase (jezelf of de gekozen groep); zonder naar de browser.
export async function addThresholdItem(t: Omit<Threshold, 'id'>, groupId: string | null = null) {
  if (signedIn()) await addRemoteThreshold(t, groupId);
  else addThreshold(t);
}
export async function removeThresholdItem(item: ThresholdItem) {
  if (item.local) removeThreshold(item.id);
  else await removeRemote('thresholds', item.id);
}

export async function addMeasureItem(ref: string, m: Omit<Measure, 'id'>, groupId: string | null = null) {
  if (signedIn()) await addRemoteMeasure({ ref, ...m }, groupId);
  else addMeasure(ref, m.date, m.kind, m.note);
}
export async function removeMeasureItem(item: MeasureItem) {
  if (item.local) removeMeasure(item.ref, item.id);
  else await removeRemote('measures', item.id);
}

/** Zelf volgen aan of uit (groupId null), of als groep. */
export async function toggleFollowItem(area: Followed, items: FollowItem[], groupId: string | null = null) {
  if (!signedIn()) {
    toggleFollow(area);
    return;
  }
  const current = items.filter((f) => f.ref === area.ref && f.groupId === groupId);
  if (!current.length) {
    await addRemoteFollow(area.ref, area.name, groupId);
    return;
  }
  for (const f of current) {
    if (f.local) toggleFollow(area);
    else await removeRemote('follows', f.id);
  }
}

/** Delen met een groep of terug naar alleen jezelf. Een item uit de browser gaat daarbij naar het account. */
export async function shareThreshold(item: ThresholdItem, groupId: string | null) {
  if (item.local) {
    await addRemoteThreshold(item, groupId);
    removeThreshold(item.id);
  } else await moveRemote('thresholds', item.id, groupId);
}
export async function shareMeasure(item: MeasureItem, groupId: string | null) {
  if (item.local) {
    await addRemoteMeasure(item, groupId);
    removeMeasure(item.ref, item.id);
  } else await moveRemote('measures', item.id, groupId);
}

/** Wat er nog in deze browser staat. */
export function localCounts() {
  return {
    follows: followed.get().length,
    thresholds: localThresholds.get().length,
    measures: Object.values(localMeasures.get()).reduce((n, list) => n + list.length, 0),
  };
}

/** Alles uit de browser naar het eigen account; wat lukt wordt uit de browser gehaald. */
export async function importLocal() {
  const remoteRefs = new Set(account.get().follows.filter((f) => f.groupId === null).map((f) => f.ref));
  for (const f of followed.get()) {
    if (!remoteRefs.has(f.ref)) await addRemoteFollow(f.ref, f.name, null);
    toggleFollow(f);
  }
  for (const t of localThresholds.get()) {
    await addRemoteThreshold(t, null);
    removeThreshold(t.id);
  }
  for (const [ref, list] of Object.entries(localMeasures.get())) {
    for (const m of list) {
      await addRemoteMeasure({ ref, date: m.date, kind: m.kind, note: m.note }, null);
      removeMeasure(ref, m.id);
    }
  }
}
