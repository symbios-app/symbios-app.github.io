/** De Hono-app van de Worker (minimaal deel van fase 0). */
import { Hono } from 'hono';
import { supabaseGuardStore, type GuardStore } from './lib/guard';
import { knmi, type KnmiDeps } from './routes/knmi';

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
  'KNMI_EDR_KEY', 'KNMI_WMS_KEY', 'COPERNICUS_CLIENT_ID', 'COPERNICUS_CLIENT_SECRET', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY',
] as const;

/** Zonder Supabase-secrets mag er niets extern worden aangeroepen (fail closed). */
const closedStore: GuardStore = {
  begin: async () => { throw new Error('budgetbewaking niet ingesteld'); },
  finish: async () => {},
};

export function createApp(overrides: Partial<KnmiDeps> = {}) {
  const app = new Hono<{ Bindings: Env; Variables: { knmi: KnmiDeps } }>();

  // Toont alleen óf een secret is ingesteld, nooit de waarde.
  app.get('/api/health', (c) => {
    const secrets = Object.fromEntries(SECRET_NAMES.map((name) => [name, Boolean(c.env?.[name])]));
    return c.json({ ok: true, time: new Date().toISOString(), secrets }, 200, { 'Cache-Control': 'no-store' });
  });

  app.use('/api/knmi/*', async (c, next) => {
    const env = c.env ?? ({} as Env);
    c.set('knmi', {
      store: env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY
        ? supabaseGuardStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY) : closedStore,
      edrKey: env.KNMI_EDR_KEY,
      wmsKey: env.KNMI_WMS_KEY,
      fetch: (input, init) => fetch(input, init),
      ...overrides,
    });
    await next();
  });
  app.route('/api/knmi', knmi);

  app.all('/api/*', (c) => c.json({ error: 'Onbekend API-endpoint' }, 404));
  // Vangnet: zou niet voorkomen door run_worker_first, maar dan toch de website tonen.
  app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));
  return app;
}
