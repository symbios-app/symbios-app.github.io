// Geen live-calls: nep-opslag en een nagebootst Copernicus (token en Statistical API).
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import type { GuardStore } from '../lib/guard';
import { STATISTICS_URL, TOKEN_URL, forgetToken } from '../sources/copernicus';

const NOW = Date.parse('2026-12-05T12:00:00Z');
const SHAPE = [[[[5.1, 52.1], [5.12, 52.1], [5.12, 52.11], [5.1, 52.11], [5.1, 52.1]]]];
const stats = (mean: number) => ({ bands: { B0: { stats: { mean, sampleCount: 1000, noDataCount: 100 } } } });
const ANSWER = { data: [
  { interval: { from: '2025-06-01T00:00:00Z', to: '2025-06-11T00:00:00Z' }, outputs: { ndvi: stats(0.71), ndmi: stats(0.32) } },
] };

function setup(options: { granted?: boolean; tokenStatus?: number; statsStatus?: number[] } = {}) {
  const calls: { url: string; auth?: string; body: string }[] = [];
  const cache = new Map<string, unknown>();
  const reserved: { key: string; cost: number }[] = [];
  const saved: { key: string; value: unknown }[] = [];
  const store: GuardStore = {
    async begin(key, _source, cost) {
      reserved.push({ key, cost });
      return { value: cache.get(key) ?? null, fresh: cache.has(key), granted: options.granted ?? true };
    },
    async finish(key, _source, _status, value) {
      saved.push({ key, value });
      if (value) cache.set(key, value);
    },
  };
  const statsStatus = [...(options.statsStatus ?? [])];
  const fake = (async (input: string, init: RequestInit) => {
    const url = String(input);
    calls.push({ url, auth: (init.headers as Record<string, string>)?.Authorization, body: String(init.body) });
    if (url === TOKEN_URL) {
      return options.tokenStatus ? new Response('nee', { status: options.tokenStatus }) : Response.json({ access_token: 'geheim-token', expires_in: 600 });
    }
    const status = statsStatus.shift() ?? 200;
    return status === 200
      ? Response.json(ANSWER, { headers: { 'x-processingunits-spent': '1.5' } })
      : new Response('fout', { status });
  }) as typeof fetch;
  const app = createApp({ store, fetch: fake, clientId: 'id', clientSecret: 'geheim-wachtwoord', now: () => NOW });
  const post = (body: unknown) => app.request('/api/satellite', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }, {} as never);
  return { post, calls, reserved, saved };
}

afterEach(() => forgetToken());

describe('/api/satellite', () => {
  it('haalt één jaar via de budgetbewaking, met een token dat niet bewaard wordt', async () => {
    const { post, calls, reserved, saved } = setup();
    const res = await post({ shape: SHAPE, year: 2025 });
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    expect(body).toMatchObject({ year: 2025, metres: 20, units: 1.5, stale: false });
    expect(body.intervals).toEqual([{ from: '2025-06-01', to: '2025-06-11', ndvi: 0.71, ndmi: 0.32, clear: expect.any(Number), pixels: 900 }]);
    expect(calls.map((c) => c.url)).toEqual([TOKEN_URL, STATISTICS_URL]);
    expect(calls[1].auth).toBe('Bearer geheim-token');
    // Het token gaat nooit naar de database; de cijfers wel.
    expect(saved.find((s) => s.key.endsWith(':token'))!.value).toBeNull();
    expect(JSON.stringify(saved)).not.toContain('geheim');
    // Een heel jaar wordt vooraf als een paar processing units gereserveerd.
    expect(reserved.find((r) => r.key.includes(':s2:'))!.cost).toBeGreaterThanOrEqual(3);
    const request = JSON.parse(calls[1].body);
    expect(request.aggregation.timeRange).toEqual({ from: '2025-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' });
  });

  it('hergebruikt het token en de cache', async () => {
    const { post, calls } = setup();
    await post({ shape: SHAPE, year: 2025 });
    await post({ shape: SHAPE, year: 2024 });
    await post({ shape: SHAPE, year: 2025 });
    expect(calls.map((c) => c.url)).toEqual([TOKEN_URL, STATISTICS_URL, STATISTICS_URL]);
  });

  it('vraagt het lopende jaar tot en met vandaag', async () => {
    const { post, calls } = setup();
    await post({ shape: SHAPE, year: 2026 });
    expect(JSON.parse(calls[1].body).aggregation.timeRange.to).toBe('2026-12-06T00:00:00Z');
  });

  it('weigert foute invoer zonder iets aan te roepen', async () => {
    const { post, calls } = setup();
    expect((await post({ shape: SHAPE, year: 2016 })).status).toBe(400);
    expect((await post({ shape: SHAPE, year: 2027 })).status).toBe(400);
    expect((await post({ shape: [[[[0, 0], [1, 1]]]], year: 2025 })).status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('roept niets aan zonder quota, en lekt geen sleutel of token', async () => {
    const { post, calls } = setup({ granted: false });
    const res = await post({ shape: SHAPE, year: 2025 });
    expect(res.status).toBe(503);
    expect(((await res.json()) as any).reason).toBe('quota');
    expect(calls).toHaveLength(0);
  });

  it('vergeet een verlopen token, en meldt een storing zonder geheimen', async () => {
    const { post, calls } = setup({ statsStatus: [401] });
    const res = await post({ shape: SHAPE, year: 2025 });
    expect(res.status).toBe(503);
    expect(await res.text()).not.toMatch(/geheim/);
    await post({ shape: SHAPE, year: 2025 });
    expect(calls.filter((c) => c.url === TOKEN_URL)).toHaveLength(2);
  });

  it('is dicht zonder Copernicus-sleutels of WORKER_TOKEN', async () => {
    const app = createApp();
    const res = await app.request('/api/satellite', { method: 'POST', body: JSON.stringify({ shape: SHAPE, year: 2025 }) }, {} as never);
    expect(res.status).toBe(503);
    const withKeys = await app.request('/api/satellite', { method: 'POST', body: JSON.stringify({ shape: SHAPE, year: 2025 }) },
      { COPERNICUS_CLIENT_ID: 'x', COPERNICUS_CLIENT_SECRET: 'y' } as never);
    expect(((await withKeys.json()) as any).reason).toBe('store');
  });
});
