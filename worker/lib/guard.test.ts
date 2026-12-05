import { describe, expect, it, vi } from 'vitest';
import { guarded, gridKey, supabaseGuardStore, type GuardStore } from './guard';

/** Nep-database die het gedrag van guard_begin/guard_finish nabootst. */
function memoryStore(quota: number, initial?: { value: unknown; fresh: boolean }) {
  let left = quota;
  let cached = initial ?? null;
  const finished: Array<{ status: number; value: unknown }> = [];
  const store: GuardStore = {
    async begin() {
      if (cached?.fresh) return { value: cached.value, fresh: true, granted: false };
      const granted = left > 0;
      if (granted) left -= 1;
      return { value: cached?.value ?? null, fresh: false, granted };
    },
    async finish(_k, _s, status, value) {
      finished.push({ status, value });
      if (value !== null) cached = { value, fresh: true };
    },
  };
  return { store, finished, quotaLeft: () => left };
}

const okResponse = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const opts = (request: (s: AbortSignal) => Promise<Response>) => ({
  key: 'test:1',
  source: 'open-meteo',
  ttlSeconds: 60,
  request,
  parse: (r: Response) => r.json() as Promise<{ t: number }>,
});

describe('guarded', () => {
  it('geeft verse cache terug zonder te callen', async () => {
    const { store } = memoryStore(10, { value: { t: 1 }, fresh: true });
    const request = vi.fn();
    const r = await guarded(store, opts(request));
    expect(r).toEqual({ state: 'fresh', value: { t: 1 }, fetchedFromSource: false });
    expect(request).not.toHaveBeenCalled();
  });

  it('callt bij een cache-miss en slaat het resultaat op', async () => {
    const { store, finished } = memoryStore(10);
    const r = await guarded(store, opts(async () => okResponse({ t: 2 })));
    expect(r).toEqual({ state: 'fresh', value: { t: 2 }, fetchedFromSource: true });
    expect(finished).toEqual([{ status: 200, value: { t: 2 } }]);
  });

  it('bewaart niets met remember: false (een token), maar telt wel mee', async () => {
    const { store, finished, quotaLeft } = memoryStore(10);
    const r = await guarded(store, { ...opts(async () => okResponse({ t: 3 })), remember: false });
    expect(r).toEqual({ state: 'fresh', value: { t: 3 }, fetchedFromSource: true });
    expect(finished).toEqual([{ status: 200, value: null }]);
    expect(quotaLeft()).toBe(9);
  });

  it('callt NOOIT zonder quota en geeft dan de oude waarde', async () => {
    const { store } = memoryStore(0, { value: { t: 3 }, fresh: false });
    const request = vi.fn();
    const r = await guarded(store, opts(request));
    expect(request).not.toHaveBeenCalled();
    expect(r).toEqual({ state: 'stale', value: { t: 3 }, fetchedFromSource: false });
  });

  it('zonder quota en zonder oude waarde: unavailable', async () => {
    const { store } = memoryStore(0);
    const r = await guarded(store, opts(vi.fn()));
    expect(r).toEqual({ state: 'unavailable', value: null, reason: 'quota' });
  });

  it('meldt 429 zodat de bron geblokkeerd wordt, en valt terug op oude waarde', async () => {
    const { store, finished } = memoryStore(10, { value: { t: 4 }, fresh: false });
    const r = await guarded(store, opts(async () => new Response('', { status: 429 })));
    expect(finished).toEqual([{ status: 429, value: null }]);
    expect(r.state).toBe('stale');
  });

  it('netwerkfout telt als status 0', async () => {
    const { store, finished } = memoryStore(10);
    const r = await guarded(store, opts(async () => { throw new Error('offline'); }));
    expect(finished).toEqual([{ status: 0, value: null }]);
    expect(r).toEqual({ state: 'unavailable', value: null, reason: 'upstream' });
  });

  it('database onbereikbaar: niet callen (fail closed)', async () => {
    const store: GuardStore = {
      begin: async () => { throw new Error('db down'); },
      finish: async () => {},
    };
    const request = vi.fn();
    const r = await guarded(store, opts(request));
    expect(request).not.toHaveBeenCalled();
    expect(r).toEqual({ state: 'unavailable', value: null, reason: 'store' });
  });

  it('100 gelijktijdige bezoekers met quotum 5 → maximaal 5 calls', async () => {
    const { store } = memoryStore(5);
    const request = vi.fn(async () => okResponse({ t: 5 }));
    // Elke bezoeker een andere sleutel, zodat de cache niet helpt: alleen het quotum beschermt.
    await Promise.all(Array.from({ length: 100 }, (_, i) => guarded(store, { ...opts(request), key: `k${i}` })));
    expect(request).toHaveBeenCalledTimes(5);
  });
});

describe('gridKey', () => {
  it('rondt af op het raster', () => {
    expect(gridKey('om', 52.3712, 4.8952, 0.1)).toBe('om:52.4:4.9');
    expect(gridKey('om', 52.3712, 4.8952, 0.25)).toBe('om:52.25:5.00');
    expect(gridKey('om', 52.3712, 4.8952, 1)).toBe('om:52:5');
  });

  it('dichtbij gelegen punten delen één sleutel', () => {
    expect(gridKey('om', 52.36, 4.91, 0.1)).toBe(gridKey('om', 52.39, 4.94, 0.1));
  });

  it('weigert onzin-coördinaten', () => {
    expect(() => gridKey('om', 200, 4, 0.1)).toThrow(RangeError);
    expect(() => gridKey('om', NaN, 4, 0.1)).toThrow(RangeError);
  });
});

describe('supabaseGuardStore', () => {
  it('stuurt de eigen sleutel mee naar de worker-functies, met alleen de publishable key', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
    const request = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response(url.endsWith('worker_guard_begin') ? JSON.stringify([{ value: null, fresh: false, granted: true }]) : '', { status: 200 });
    }) as unknown as typeof fetch;
    const store = supabaseGuardStore('https://db.example', 'sb_publishable_x', 'geheim', request);
    expect(await store.begin('k', 'copernicus-sh', 2)).toEqual({ value: null, fresh: false, granted: true });
    await store.finish('k', 'copernicus-sh', 200, { a: 1 }, 60);
    expect(calls.map((c) => c.url)).toEqual(['https://db.example/rest/v1/rpc/worker_guard_begin', 'https://db.example/rest/v1/rpc/worker_guard_finish']);
    expect(calls[0].body).toEqual({ p_token: 'geheim', p_key: 'k', p_source: 'copernicus-sh', p_cost: 2 });
    expect(calls[0].headers).toEqual({ apikey: 'sb_publishable_x', 'Content-Type': 'application/json' });
  });

  it('faalt dicht als de database weigert', async () => {
    const request = (async () => new Response('{"code":"42501"}', { status: 403 })) as unknown as typeof fetch;
    const store = supabaseGuardStore('https://db.example', 'k', 'fout', request);
    const result = await guarded(store, opts(async () => okResponse({ t: 1 })));
    expect(result).toEqual({ state: 'unavailable', value: null, reason: 'store' });
  });
});
