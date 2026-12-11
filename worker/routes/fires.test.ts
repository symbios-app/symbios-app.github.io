// Geen live-calls: nep-opslag en een nagebootste CSV van NASA FIRMS (in __fixtures__, met de kolommen van VIIRS NRT).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { GuardStore } from '../lib/guard';

const CSV = readFileSync('worker/sources/__fixtures__/firms-area.csv', 'utf8');
const NOW = Date.parse('2026-12-11T09:00:00Z');

function setup(options: { granted?: boolean; status?: number; key?: string | null } = {}) {
  const calls: string[] = [];
  const cache = new Map<string, unknown>();
  const reserved: { key: string; source: string; cost: number }[] = [];
  const store: GuardStore = {
    async begin(key, source, cost) {
      reserved.push({ key, source, cost });
      return { value: cache.get(key) ?? null, fresh: cache.has(key), granted: options.granted ?? true };
    },
    async finish(key, _source, _status, value) {
      if (value) cache.set(key, value);
    },
  };
  const fake = (async (input: string) => {
    calls.push(String(input));
    if (options.status) return new Response('fout', { status: options.status });
    // Alleen het oudste blok van NOAA-20 heeft branden.
    const csv = String(input).includes('VIIRS_NOAA20_NRT') && String(input).endsWith('/2026-12-02') ? CSV : CSV.split('\n')[0];
    return new Response(csv, { headers: { 'Content-Type': 'text/csv' } });
  }) as typeof fetch;
  const app = createApp({ store, fetch: fake, now: () => NOW, ...(options.key === null ? {} : { firmsKey: options.key ?? 'kaartsleutel' }) });
  const get = (query: string) => app.request(`/api/fires${query}`, {}, {} as never);
  return { get, calls, reserved };
}

describe('/api/fires', () => {
  it('haalt tien dagen op in twee blokken per satelliet, met de kosten per dag', async () => {
    const { get, calls, reserved } = setup();
    const res = await get('?bbox=51.95,4.95,52.1,5.1');
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body).toMatchObject({ source: 'NASA FIRMS', from: '2026-12-02', to: '2026-12-11', stale: false });
    expect(body.fires.map((f: any) => f.confidence)).toEqual(['n', 'h', 'n']);
    expect(calls).toHaveLength(4);
    expect(calls[0]).toBe('https://firms.modaps.eosdis.nasa.gov/api/area/csv/kaartsleutel/VIIRS_NOAA20_NRT/4.95,51.95,5.10,52.10/5/2026-12-02');
    expect(calls.some((u) => u.includes('VIIRS_NOAA21_NRT') && u.endsWith('/5/2026-12-07'))).toBe(true);
    expect(reserved.every((r) => r.source === 'firms' && r.cost === 5)).toBe(true);
    // De sleutel staat niet in de cache-sleutel.
    expect(reserved.some((r) => r.key.includes('kaartsleutel'))).toBe(false);
    await get('?bbox=51.95,4.95,52.1,5.1');
    expect(calls).toHaveLength(4);
  });

  it('weigert kaders buiten het raster of te groot, en werkt niet zonder sleutel', async () => {
    const { get, calls } = setup();
    expect((await get('?bbox=51.951,4.95,52.1,5.1')).status).toBe(400);
    expect((await get('?bbox=50,3,54,7')).status).toBe(400);
    expect((await get('?bbox=1,2,3')).status).toBe(400);
    expect((await get('')).status).toBe(400);
    const off = setup({ key: null });
    expect((await off.get('?bbox=51.95,4.95,52.1,5.1')).status).toBe(503);
    expect([...calls, ...off.calls]).toHaveLength(0);
  });

  it('een ontbrekend blok geeft geen half antwoord', async () => {
    const down = setup({ status: 500 });
    const res = await down.get('?bbox=51.95,4.95,52.1,5.1');
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: 'upstream' });
    const none = setup({ granted: false });
    expect(await (await none.get('?bbox=51.95,4.95,52.1,5.1')).json()).toMatchObject({ reason: 'quota' });
  });
});
