// Geen live-calls: nep-opslag en een nagebootst Rijkswaterstaat (ingekort echt antwoord in __fixtures__).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { GuardStore } from '../lib/guard';
import { LATEST_URL } from '../sources/rws';

const ANSWER = readFileSync('worker/sources/__fixtures__/rws-laatste.json', 'utf8');
const NOW = Date.parse('2026-12-06T21:05:00Z');

function setup(options: { granted?: boolean; status?: number } = {}) {
  const calls: { url: string; body: string }[] = [];
  const cache = new Map<string, unknown>();
  const reserved: { key: string; source: string }[] = [];
  const store: GuardStore = {
    async begin(key, source) {
      reserved.push({ key, source });
      return { value: cache.get(key) ?? null, fresh: cache.has(key), granted: options.granted ?? true };
    },
    async finish(key, _source, _status, value) {
      if (value) cache.set(key, value);
    },
  };
  const fake = (async (input: string, init: RequestInit) => {
    calls.push({ url: String(input), body: String(init.body) });
    return options.status ? new Response('fout', { status: options.status }) : new Response(ANSWER, { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  const app = createApp({ store, fetch: fake, now: () => NOW });
  const get = (code: string) => app.request(`/api/water/${code}`, {}, {} as never);
  return { get, calls, reserved };
}

describe('/api/water', () => {
  it('haalt de laatste meting van één meetpunt via de budgetbewaking, en bewaart die', async () => {
    const { get, calls, reserved } = setup();
    const res = await get('hoekvanholland');
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body).toMatchObject({ code: 'hoekvanholland', name: 'Hoek van Holland', source: 'Rijkswaterstaat', stale: false });
    expect(body.readings.map((r: any) => [r.measure, r.value, r.unit])).toEqual([['T', 8.1, '°C'], ['WATHTE', -75, 'cm NAP']]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(LATEST_URL);
    // Alleen de reeksen van de apparaten uit de lijst.
    expect(JSON.parse(calls[0].body).AquoPlusWaarnemingMetadataLijst).toHaveLength(2);
    expect(reserved[0]).toEqual({ key: 'rws:laatste:hoekvanholland', source: 'rws' });
    // Tweede keer uit de cache, zonder aanroep.
    expect((await get('hoekvanholland')).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it('weigert meetpunten die niet in de lijst staan, zonder aanroep', async () => {
    const { get, calls, reserved } = setup();
    expect((await get('bestaat-niet')).status).toBe(404);
    expect((await get('x'.repeat(200))).status).toBe(404);
    expect(calls).toHaveLength(0);
    expect(reserved).toHaveLength(0);
  });

  it('geen quotum of een storing: 503 met de reden, nooit een extra aanroep', async () => {
    const none = setup({ granted: false });
    const res = await none.get('hoekvanholland');
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: 'quota' });
    expect(none.calls).toHaveLength(0);
    const down = setup({ status: 502 });
    expect(await (await down.get('hoekvanholland')).json()).toMatchObject({ reason: 'upstream' });
    expect(down.calls).toHaveLength(1);
  });

  it('zonder budgetbewaking (geen secrets) gaat er niets naar buiten', async () => {
    const app = createApp();
    const res = await app.request('/api/water/hoekvanholland', {}, {} as never);
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ reason: 'store' });
  });
});
