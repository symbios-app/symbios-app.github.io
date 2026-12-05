/**
 * Poortwachter voor ALLE externe API-calls. Zie docs/decisions/001-budgetbewaking.md.
 *
 * Regel: geen enkele `fetch` naar een externe API buiten `guarded()` om.
 *
 * Flow per aanroep (maximaal 3 subrequests, bij een cache-hit maar 1):
 *   1. guard_begin  → verse cache? klaar. Anders: quota reserveren in de database.
 *   2. fetch        → alleen als er quota is.
 *   3. guard_finish → cache bijwerken, of bij 429/5xx de bron tijdelijk blokkeren.
 * Lukt stap 2 niet (geen quota, fout, time-out), dan krijg je de laatst bekende waarde
 * ("stale") of netjes `unavailable` – nooit een extra call.
 */

export type GuardState = 'fresh' | 'stale' | 'unavailable';

export type GuardResult<T> =
  | { state: 'fresh' | 'stale'; value: T; fetchedFromSource: boolean }
  | { state: 'unavailable'; value: null; reason: 'quota' | 'upstream' | 'store' };

export interface BeginResult {
  value: unknown | null;
  fresh: boolean;
  granted: boolean;
}

/** Opslaglaag. In productie: Supabase (supabaseGuardStore). In tests: een nep-implementatie. */
export interface GuardStore {
  begin(key: string, source: string, cost: number): Promise<BeginResult>;
  finish(key: string, source: string, status: number, value: unknown | null, ttlSeconds: number): Promise<void>;
}

export interface GuardOptions<T> {
  /** Unieke, eindige cache-sleutel. Gebruik gridKey() voor coördinaten. */
  key: string;
  /** Moet bestaan in de tabel api_quota, anders wordt er nooit gecalld. */
  source: string;
  /** Hoe lang het antwoord vers blijft (zie docs/SPEC.md §4). */
  ttlSeconds: number;
  /** Kosten in "calls" (bv. geschatte processing units). Standaard 1. */
  cost?: number;
  /** Doet de echte request. Krijgt een AbortSignal mee voor de time-out. */
  request: (signal: AbortSignal) => Promise<Response>;
  /** Zet het antwoord om naar wat je wilt cachen (klein houden: max 200 kB). */
  parse: (res: Response) => Promise<T>;
  /** Time-out in ms. Standaard 8000. */
  timeoutMs?: number;
  /** false: het antwoord niet in de database bewaren (bv. een toegangstoken). Telt wel mee in het quotum. */
  remember?: boolean;
}

export async function guarded<T>(store: GuardStore, opts: GuardOptions<T>): Promise<GuardResult<T>> {
  const { key, source, ttlSeconds, cost = 1, request, parse, timeoutMs = 8000, remember = true } = opts;

  let begin: BeginResult;
  try {
    begin = await store.begin(key, source, cost);
  } catch {
    // Database onbereikbaar: we weten niets over het quotum, dus NIET callen (fail closed).
    return { state: 'unavailable', value: null, reason: 'store' };
  }

  const fallback = (reason: 'quota' | 'upstream'): GuardResult<T> =>
    begin.value !== null && begin.value !== undefined
      ? { state: 'stale', value: begin.value as T, fetchedFromSource: false }
      : { state: 'unavailable', value: null, reason };

  if (begin.fresh) return { state: 'fresh', value: begin.value as T, fetchedFromSource: false };
  if (!begin.granted) return fallback('quota');

  let status = 0;
  let parsed: T | null = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await request(controller.signal);
    status = res.status;
    if (res.ok) parsed = await parse(res);
  } catch {
    status = 0; // netwerkfout, time-out of parse-fout → telt als storing
    parsed = null;
  } finally {
    clearTimeout(timer);
  }

  const ok = status >= 200 && status < 300 && parsed !== null;
  try {
    await store.finish(key, source, ok ? status : status || 0, ok && remember ? parsed : null, ttlSeconds);
  } catch {
    /* melden mislukt: resultaat is nog steeds bruikbaar */
  }

  return ok ? { state: 'fresh', value: parsed as T, fetchedFromSource: true } : fallback('upstream');
}

/**
 * Rondt coördinaten af op een raster, zodat er een EINDIG aantal cache-sleutels bestaat.
 * Daardoor is het maximale aantal calls vooraf uit te rekenen, ongeacht het aantal bezoekers.
 *
 *   gridKey('open-meteo:forecast', 52.3712, 4.8952, 0.1) → 'open-meteo:forecast:52.4:4.9'
 */
export function gridKey(prefix: string, lat: number, lon: number, cellDeg: number): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new RangeError(`Ongeldige coördinaat: ${lat}, ${lon}`);
  }
  if (!(cellDeg > 0)) throw new RangeError('cellDeg moet groter dan 0 zijn');
  const decimals = (String(cellDeg).split('.')[1] ?? '').length;
  const snap = (v: number) => (Math.round(v / cellDeg) * cellDeg).toFixed(decimals);
  return `${prefix}:${snap(lat)}:${snap(lon)}`;
}

/**
 * Productie-implementatie op Supabase (PostgREST RPC): de publishable key plus de eigen sleutel van de Worker
 * (WORKER_TOKEN). De database controleert die sleutel; zie docs/decisions/020-worker-toegang.md.
 */
export function supabaseGuardStore(supabaseUrl: string, publishableKey: string, token: string, request: typeof fetch = fetch): GuardStore {
  const rpc = async (fn: string, body: Record<string, unknown>) => {
    const res = await request(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: token, ...body }),
    });
    if (!res.ok) throw new Error(`${fn} faalde: HTTP ${res.status}`);
    return res;
  };

  return {
    async begin(key, source, cost) {
      const res = await rpc('worker_guard_begin', { p_key: key, p_source: source, p_cost: cost });
      const rows = (await res.json()) as Array<{ value: unknown; fresh: boolean; granted: boolean }>;
      const row = rows[0] ?? { value: null, fresh: false, granted: false };
      return { value: row.value ?? null, fresh: Boolean(row.fresh), granted: Boolean(row.granted) };
    },
    async finish(key, source, status, value, ttlSeconds) {
      await rpc('worker_guard_finish', {
        p_key: key,
        p_source: source,
        p_status: status,
        p_value: value,
        p_ttl_seconds: ttlSeconds,
      });
    },
  };
}
