/** De Hono-app van de Worker (minimaal deel van fase 0). */
import { Hono } from 'hono';
import { supabaseGuardStore, type GuardStore } from './lib/guard';
import { knmi, type KnmiDeps } from './routes/knmi';
import { satellite } from './routes/satellite';
import type { CopernicusDeps } from './sources/copernicus';

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  KNMI_EDR_KEY?: string;
  KNMI_WMS_KEY?: string;
  COPERNICUS_CLIENT_ID?: string;
  COPERNICUS_CLIENT_SECRET?: string;
  /** Openbaar (wrangler.jsonc, vars). */
  SUPABASE_URL?: string;
  SUPABASE_KEY?: string;
  /** Eigen sleutel van de Worker voor de budgetbewaking (scripts/worker-token.mjs). */
  WORKER_TOKEN?: string;
}

const SECRET_NAMES = ['KNMI_EDR_KEY', 'KNMI_WMS_KEY', 'COPERNICUS_CLIENT_ID', 'COPERNICUS_CLIENT_SECRET', 'WORKER_TOKEN'] as const;

/** De budgetbewaking, of dicht als die niet is ingesteld. */
export function storeFor(env: Env | undefined): GuardStore {
  return env?.SUPABASE_URL && env.SUPABASE_KEY && env.WORKER_TOKEN
    ? supabaseGuardStore(env.SUPABASE_URL, env.SUPABASE_KEY, env.WORKER_TOKEN) : closedStore;
}

/** Zonder Supabase-secrets mag er niets extern worden aangeroepen (fail closed). */
const closedStore: GuardStore = {
  begin: async () => { throw new Error('budgetbewaking niet ingesteld'); },
  finish: async () => {},
};

/** Voor tests: nep-opslag, nep-fetch, vaste tijd en nep-sleutels. */
type Overrides = Partial<KnmiDeps & CopernicusDeps>;

export function createApp(overrides: Overrides = {}) {
  const app = new Hono<{ Bindings: Env; Variables: { knmi: KnmiDeps; satellite: CopernicusDeps } }>();

  // Toont alleen óf een secret is ingesteld, nooit de waarde.
  app.get('/api/health', (c) => {
    const secrets = Object.fromEntries(SECRET_NAMES.map((name) => [name, Boolean(c.env?.[name])]));
    return c.json({ ok: true, time: new Date().toISOString(), secrets }, 200, { 'Cache-Control': 'no-store' });
  });

  app.use('/api/knmi/*', async (c, next) => {
    const env = c.env ?? ({} as Env);
    c.set('knmi', {
      store: storeFor(env),
      edrKey: env.KNMI_EDR_KEY,
      wmsKey: env.KNMI_WMS_KEY,
      fetch: (input, init) => fetch(input, init),
      ...overrides,
    });
    await next();
  });
  app.route('/api/knmi', knmi);

  app.use('/api/satellite', async (c, next) => {
    const env = c.env ?? ({} as Env);
    c.set('satellite', {
      store: overrides.store ?? storeFor(env),
      clientId: overrides.clientId ?? env.COPERNICUS_CLIENT_ID,
      clientSecret: overrides.clientSecret ?? env.COPERNICUS_CLIENT_SECRET,
      fetch: overrides.fetch ?? ((input, init) => fetch(input, init)),
      now: overrides.now ?? Date.now,
    });
    await next();
  });
  app.route('/api/satellite', satellite);

  app.all('/api/*', (c) => c.json({ error: 'Onbekend API-endpoint' }, 404));
  // Vangnet: zou niet voorkomen door run_worker_first, maar dan toch de website tonen.
  app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));
  return app;
}
