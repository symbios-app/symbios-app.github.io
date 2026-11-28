/**
 * Minimale Worker (voorloper van fase 0).
 *
 * Waarom: een Worker met alleen statische bestanden kan geen secrets krijgen. Met deze code
 * kunnen KNMI_EDR_KEY, COPERNICUS_CLIENT_ID enz. als runtime-secret worden ingesteld.
 *
 * Alleen /api/* komt hier binnen (assets.run_worker_first in wrangler.jsonc); al het andere
 * gaat rechtstreeks naar de website in ./dist. In fase 0 wordt dit vervangen door de Hono-app.
 */

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  KNMI_EDR_KEY?: string;
  KNMI_WMS_KEY?: string;
  COPERNICUS_CLIENT_ID?: string;
  COPERNICUS_CLIENT_SECRET?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const SECRET_NAMES = [
  'KNMI_EDR_KEY',
  'KNMI_WMS_KEY',
  'COPERNICUS_CLIENT_ID',
  'COPERNICUS_CLIENT_SECRET',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
] as const;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') {
      // Toont alleen óf een secret is ingesteld, nooit de waarde.
      const secrets = Object.fromEntries(SECRET_NAMES.map((name) => [name, Boolean(env[name])]));
      return Response.json(
        { ok: true, time: new Date().toISOString(), secrets },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (url.pathname.startsWith('/api/')) {
      return Response.json({ error: 'Onbekend API-endpoint' }, { status: 404 });
    }

    // Vangnet: zou niet voorkomen door run_worker_first, maar dan toch de website tonen.
    return env.ASSETS.fetch(request);
  },
};
