// Zero trust in de Worker (docs/decisions/026-zero-trust.md): headers, andere sites, grens per adres, grootte en soort
// van de invoer, en /api/health zonder sleutelnamen. Geen live-calls.
import { describe, expect, it } from 'vitest';
import { createApp, type Env, type RateLimit } from './app';

const SHAPE = [[[[5.1, 52.1], [5.12, 52.1], [5.12, 52.11], [5.1, 52.11], [5.1, 52.1]]]];

/** Een teller zoals de binding van Cloudflare: `limit` verzoeken per sleutel. */
function limiter(limit: number): RateLimit & { seen: string[] } {
  const counts = new Map<string, number>();
  const seen: string[] = [];
  return {
    seen,
    async limit({ key }) {
      seen.push(key);
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      return { success: n <= limit };
    },
  };
}

describe('beveiliging van de API', () => {
  it('zet beveiligingsheaders op elk antwoord, ook op een fout', async () => {
    const app = createApp();
    for (const path of ['/api/health', '/api/bestaat-niet']) {
      const res = await app.request(path, {}, {} as Env);
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(res.headers.get('X-Frame-Options')).toBe('DENY');
      expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'none'");
      expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');
      expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
      expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
    }
  });

  it('weigert aanroepen die een andere site via de browser doet; eigen site en directe aanroepen mogen', async () => {
    const app = createApp();
    const status = async (site?: string) =>
      (await app.request('/api/health', { headers: site ? { 'Sec-Fetch-Site': site } : {} }, {} as Env)).status;
    expect(await status('cross-site')).toBe(403);
    expect(await status('same-origin')).toBe(200);
    expect(await status('none')).toBe(200);
    expect(await status()).toBe(200);
  });

  it('begrenst per adres, voor de satelliet strenger', async () => {
    const app = createApp();
    const env = { API_LIMIT: limiter(3), SATELLITE_LIMIT: limiter(1) } as unknown as Env;
    const get = (ip: string) => app.request('/api/health', { headers: { 'CF-Connecting-IP': ip } }, env);
    expect([(await get('1.1.1.1')).status, (await get('1.1.1.1')).status, (await get('1.1.1.1')).status]).toEqual([200, 200, 200]);
    const blocked = await get('1.1.1.1');
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBe('60');
    // Een ander adres heeft een eigen teller.
    expect((await get('2.2.2.2')).status).toBe(200);
    const post = () => app.request('/api/satellite', {
      method: 'POST', headers: { 'CF-Connecting-IP': '3.3.3.3', 'Content-Type': 'application/json' }, body: JSON.stringify({ shape: SHAPE, year: 2025 }),
    }, env);
    expect((await post()).status).not.toBe(429);
    expect((await post()).status).toBe(429);
  });

  it('laat een storende teller niets blokkeren (de budgetbewaking blijft de harde grens)', async () => {
    const app = createApp();
    const broken: RateLimit = { limit: async () => { throw new Error('storing'); } };
    expect((await app.request('/api/health', {}, { API_LIMIT: broken } as unknown as Env)).status).toBe(200);
  });

  it('meldt alleen wat werkt, niet welke sleutels er zijn', async () => {
    const app = createApp();
    const env = { SUPABASE_URL: 'https://x', SUPABASE_KEY: 'k', WORKER_TOKEN: 't', COPERNICUS_CLIENT_ID: 'a', COPERNICUS_CLIENT_SECRET: 'b' } as Env;
    const body = await (await app.request('/api/health', {}, env)).json() as { features: unknown };
    expect(body.features).toEqual({ knmi: false, satellite: true, water: true, air: false, fires: false });
    expect(JSON.stringify(body)).not.toMatch(/COPERNICUS|WORKER_TOKEN|SUPABASE/);
  });

  it('de satelliet wil JSON van hooguit 64 kB', async () => {
    const app = createApp({ clientId: 'a', clientSecret: 'b' });
    const post = (body: string, type: string) => app.request('/api/satellite', { method: 'POST', headers: { 'Content-Type': type }, body }, {} as Env);
    // Zoals een formulier of een no-cors-aanroep van een andere site.
    expect((await post(JSON.stringify({ shape: SHAPE, year: 2025 }), 'text/plain')).status).toBe(415);
    expect((await post(' '.repeat(70_000), 'application/json')).status).toBe(413);
  });
});
