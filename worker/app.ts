/**
 * De Hono-app van de Worker. Zero trust (docs/decisions/026-zero-trust.md): elk verzoek wordt gecontroleerd, ook als
 * het van de eigen site lijkt te komen. Volgorde: beveiligingsheaders → geen andere sites → grens per adres → route.
 * De harde grens voor externe bronnen blijft de budgetbewaking (guarded()), die dichtgaat als er iets ontbreekt.
 */
import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { supabaseGuardStore, type GuardStore } from './lib/guard';
import { air } from './routes/air';
import { fires } from './routes/fires';
import { knmi, type KnmiDeps } from './routes/knmi';
import { place } from './routes/place';
import { satellite } from './routes/satellite';
import { water } from './routes/water';
import type { CopernicusDeps } from './sources/copernicus';
import type { FirmsDeps } from './sources/firms';
import type { OpenAqDeps } from './sources/openaq';
import type { RwsDeps } from './sources/rws';

export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
  KNMI_EDR_KEY?: string;
  KNMI_WMS_KEY?: string;
  COPERNICUS_CLIENT_ID?: string;
  COPERNICUS_CLIENT_SECRET?: string;
  /** Meetstations lucht (OpenAQ) en brandhaarden (NASA FIRMS). */
  OPENAQ_KEY?: string;
  FIRMS_MAP_KEY?: string;
  /** Openbaar (wrangler.jsonc, vars). */
  SUPABASE_URL?: string;
  SUPABASE_KEY?: string;
  /** Eigen sleutel van de Worker voor de budgetbewaking (scripts/worker-token.mjs). */
  WORKER_TOKEN?: string;
  /** Rate limiting van Cloudflare (wrangler.jsonc, ratelimits): per adres en per minuut. */
  API_LIMIT?: RateLimit;
  SATELLITE_LIMIT?: RateLimit;
}

export type RateLimit = { limit(options: { key: string }): Promise<{ success: boolean }> };

/** Wat werkt, zonder te zeggen welke sleutels er zijn. */
export function featuresOf(env: Env | undefined) {
  const guard = Boolean(env?.WORKER_TOKEN && env.SUPABASE_URL && env.SUPABASE_KEY);
  return {
    knmi: guard && Boolean(env?.KNMI_EDR_KEY),
    satellite: guard && Boolean(env?.COPERNICUS_CLIENT_ID && env.COPERNICUS_CLIENT_SECRET),
    // Rijkswaterstaat heeft geen sleutel: alleen de budgetbewaking moet er zijn.
    water: guard,
    air: guard && Boolean(env?.OPENAQ_KEY),
    fires: guard && Boolean(env?.FIRMS_MAP_KEY),
  };
}

/** Lokaal en in tests is er geen binding; dan telt alleen de budgetbewaking. Een storing van de teller blokkeert niets. */
async function within(limiter: RateLimit | undefined, key: string) {
  if (!limiter) return true;
  try {
    return (await limiter.limit({ key })).success;
  } catch {
    return true;
  }
}

const tooMany = (c: Context) => c.json({ error: 'Te veel aanvragen. Probeer het over een minuut opnieuw.' }, 429, { 'Retry-After': '60' });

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
type Overrides = Partial<KnmiDeps & CopernicusDeps & { openaqKey: string; firmsKey: string }>;

export function createApp(overrides: Overrides = {}) {
  const app = new Hono<{
    Bindings: Env; Variables: { knmi: KnmiDeps; satellite: CopernicusDeps; water: RwsDeps; air: OpenAqDeps; fires: FirmsDeps };
  }>();

  // Elk antwoord: niet in een frame, niet door een andere site te gebruiken, geen eigen inhoud die iets uitvoert.
  app.use('/api/*', secureHeaders({
    contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    xFrameOptions: 'DENY',
    strictTransportSecurity: 'max-age=31536000; includeSubDomains',
  }));

  // Een andere site mag de browser van een bezoeker niet laten aanroepen (dat zou het quotum van iedereen opmaken).
  // Browsers sturen Sec-Fetch-Site altijd mee; een directe aanroep (curl, een script) niet, die valt onder de grens.
  app.use('/api/*', async (c, next) => {
    if (c.req.header('Sec-Fetch-Site') === 'cross-site') return c.json({ error: 'Alleen vanaf deze site.' }, 403);
    await next();
  });

  // Grens per adres: 120 per minuut voor de hele API, 20 per minuut voor de satelliet (duur in processing units).
  app.use('/api/*', async (c, next) => {
    const key = c.req.header('CF-Connecting-IP') ?? 'onbekend';
    if (!(await within(c.env?.API_LIMIT, key))) return tooMany(c);
    if (c.req.path.startsWith('/api/satellite') && !(await within(c.env?.SATELLITE_LIMIT, key))) return tooMany(c);
    await next();
  });

  app.get('/api/health', (c) =>
    c.json({ ok: true, time: new Date().toISOString(), features: featuresOf(c.env) }, 200, { 'Cache-Control': 'no-store' }));

  // Ongeveer waar de bezoeker is (Cloudflare, zonder externe aanroep): de kaart begint in de buurt.
  app.route('/api/plek', place);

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

  // Een vorm is hooguit 1000 punten (±25 kB); meer lezen we niet.
  app.use('/api/satellite', bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'Te groot: hooguit 64 kB.' }, 413) }));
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

  app.use('/api/water/*', async (c, next) => {
    c.set('water', {
      store: overrides.store ?? storeFor(c.env),
      fetch: overrides.fetch ?? ((input, init) => fetch(input, init)),
      now: overrides.now ?? Date.now,
    });
    await next();
  });
  app.route('/api/water', water);

  // Bronnen met een sleutel: zonder sleutel antwoorden ze 503 zonder iets aan te roepen.
  const common = (env: Env | undefined) => ({
    store: overrides.store ?? storeFor(env),
    fetch: overrides.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init)),
    now: overrides.now ?? Date.now,
  });
  app.use('/api/air', async (c, next) => {
    c.set('air', { ...common(c.env), key: overrides.openaqKey ?? c.env?.OPENAQ_KEY });
    await next();
  });
  app.route('/api/air', air);
  app.use('/api/fires', async (c, next) => {
    c.set('fires', { ...common(c.env), key: overrides.firmsKey ?? c.env?.FIRMS_MAP_KEY });
    await next();
  });
  app.route('/api/fires', fires);

  app.all('/api/*', (c) => c.json({ error: 'Onbekend API-endpoint' }, 404));
  // Vangnet: zou niet voorkomen door run_worker_first, maar dan toch de website tonen.
  app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));
  return app;
}
