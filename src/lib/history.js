// Opslaan en ophalen van snapshots: Supabase als die is ingesteld,
// anders een lokale history in localStorage.

import { supabase, TABLE } from './supabase.js';
import { SOURCES } from './sources.js';
import { getCached, setCached } from './cache.js';

const LOCAL_KEY = 'symbios:history';
const LOCAL_MAX = 500;

function readLocal() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeLocal(rows) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(rows.slice(-LOCAL_MAX)));
  } catch {
    /* negeren */
  }
}

/** Slaat een snapshot op. Dubbele metingen (zelfde bron + tijdstip) worden genegeerd. */
export async function saveSnapshot(snap) {
  if (supabase) {
    const { error } = await supabase
      .from(TABLE)
      .upsert(snap, { onConflict: 'source,observed_at', ignoreDuplicates: true });
    if (error) throw new Error(`Supabase opslaan mislukt: ${error.message}`);
    return;
  }
  const rows = readLocal();
  if (!rows.some((r) => r.source === snap.source && r.observed_at === snap.observed_at)) {
    rows.push({ ...snap, fetched_at: new Date().toISOString() });
    writeLocal(rows);
  }
}

/** Haalt de history op, oudste eerst. */
export async function loadHistory(source, limit = 200) {
  if (supabase) {
    const { data, error } = await supabase
      .from(TABLE)
      .select('observed_at, value, fetched_at')
      .eq('source', source)
      .order('observed_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(`Supabase lezen mislukt: ${error.message}`);
    return data.reverse();
  }
  return readLocal()
    .filter((r) => r.source === source)
    .sort((a, b) => a.observed_at.localeCompare(b.observed_at))
    .slice(-limit);
}

/**
 * Haalt de nieuwste data op met caching in drie lagen:
 *   1. localStorage (deze browser, binnen TTL)
 *   2. Supabase (laatste snapshot, binnen TTL – gedeeld door alle bezoekers)
 *   3. de externe API zelf (resultaat wordt opgeslagen)
 * Geeft { snapshot, origin } terug, origin = 'browser-cache' | 'supabase-cache' | 'api'.
 */
export async function getLatest(sourceId, { force = false } = {}) {
  const source = SOURCES[sourceId];
  const cacheKey = `latest:${sourceId}`;

  if (!force) {
    const cached = getCached(cacheKey, source.ttlMs);
    if (cached) return { snapshot: cached, origin: 'browser-cache' };

    if (supabase) {
      const since = new Date(Date.now() - source.ttlMs).toISOString();
      const { data } = await supabase
        .from(TABLE)
        .select('source, observed_at, value, payload, fetched_at')
        .eq('source', sourceId)
        .gte('fetched_at', since)
        .order('observed_at', { ascending: false })
        .limit(1);
      if (data?.length) {
        setCached(cacheKey, data[0]);
        return { snapshot: data[0], origin: 'supabase-cache' };
      }
    }
  }

  const snapshot = await source.fetch();
  await saveSnapshot(snapshot);
  setCached(cacheKey, snapshot);
  return { snapshot, origin: 'api' };
}
