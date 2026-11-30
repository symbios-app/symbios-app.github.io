# Symbios – instructies voor Claude Code

Symbios is een monitoringplatform voor bos- en natuurgebieden (bodem, water, droogte, brandrisico,
stikstof). De volledige productspecificatie staat in `docs/SPEC.md` – lees die voordat je aan een
nieuwe fase begint. Communiceer met de gebruiker in het Nederlands.

## Architectuur (doel)

- **Eén Cloudflare Worker** (`wrangler.jsonc`) die twee dingen doet:
  - statische frontend uit `./dist` (React + Vite), en
  - **Hono-API** onder `/api/*` (via `assets.run_worker_first: ["/api/*"]`) plus cron-triggers.
- **Supabase** (Postgres + PostGIS) voor opslag, cache, auth en RLS.
- **Expo-app** (later, fase 9) in `apps/mobile`, die dezelfde `/api` gebruikt.
- Deploy: elke push naar `main` wordt automatisch gebouwd en gedeployd door Cloudflare Workers Builds
  (build: `npm run build`, deploy: `npx wrangler deploy`). Er is geen GitHub Pages meer.

Gewenste mappenstructuur (groei hier naartoe, niet alles in één keer):

```
src/                 frontend (React)
worker/              Hono-API + cron (TypeScript)
  routes/            één bestand per resource (pins, areas, ingest, layers …)
  sources/           één bestand per externe databron (zie skill nieuwe-databron)
  lib/               units.ts, confidence.ts, cache.ts, fwi.ts, regression.ts, geo.ts
shared/              types en pure functies die frontend, worker en app delen
supabase/migrations/ SQL-migraties (zie skill supabase-migratie)
docs/                SPEC.md, beslissingen (docs/decisions/*.md)
```

## Harde randvoorwaarden (gratis limieten)

- **Cloudflare Workers Free:** 100.000 requests/dag, **10 ms CPU per aanroep** (ook per cron),
  **50 externe subrequests per aanroep**, **max. 5 cron-triggers per account**. Dus:
  - geen zware berekeningen of grote bestanden parsen in de Worker; doe het in SQL (PostGIS)
    of vooraf;
  - cron-werk opdelen in kleine batches; combineer taken in één cron-handler die op het tijdstip
    schakelt (`controller.cron`);
  - zware/eenmalige backfills (bijv. 40 jaar historie) via een Node-script in GitHub Actions
    (`scripts/`), niet in de Worker.
- **Supabase Free:** 500 MB database. Sla **geen** uurlijkse ruwe data voor 40 jaar op. Bewaar
  historie als dag- of maandaggregaten (min/max/gem) en ruwe data alleen recent (bijv. 30 dagen).
- Externe API's: respecteer rate limits (SoilGrids is traag/gelimiteerd, FIRMS vraagt een MAP_KEY,
  Copernicus Statistical API werkt met een maandelijks quotum aan processing units). Cache altijd
  volgens de TTL's in `docs/SPEC.md` §4.
- Kaartlagen die als WMS/WMTS bestaan worden **rechtstreeks** in de kaart geladen, niet via de Worker.

## Budgetbewaking (verplicht – zie docs/decisions/001-budgetbewaking.md)

- **Elke** externe API-call gaat via `guarded()` uit `worker/lib/guard.ts`. Een kale `fetch` naar
  een externe API is een bug. De browser roept geen externe API's aan (behalve WMS/WMTS-tegels).
  Tijdelijke uitzonderingen op verzoek van de gebruiker: de API-testpagina (`docs/decisions/002-api-verkenner.md`)
  en de open bronnen zonder sleutel in `src/data/live/` (`docs/decisions/004-echte-data.md`). Bronnen met
  sleutel blijven uitsluitend in de Worker.
- Coördinaten in cache-sleutels altijd via `gridKey()` (eindig aantal sleutels).
- Nieuwe bron → eerst een rij in `api_quota` (±50 % van de officiële limiet, limiet in
  `official_limit`). Zonder rij weigert de database elke call.
- Nieuwe tabel die groeit → trigger `refuse_when_frozen` + rij in `retention_policy`.
  `select * from unguarded_tables` moet leeg zijn.
- Historie: uur → dag (2 jaar) → maand. Meetwaarden als `real`-kolommen, niet als jsonb.
- Pas de grenzen in `api_quota` / `storage_guard` nooit omhoog aan zonder het de gebruiker te vragen.

## Codeerregels

- **TypeScript** voor alle nieuwe code (frontend, worker, shared). Bestaande `.js/.jsx` mag je
  geleidelijk omzetten.
- Alle eenheidsconversies in `worker/lib/units.ts` / `shared/`, met unit-tests (Vitest). Nooit
  conversies verspreid door de code.
- Elk datapunt draagt: `value`, `unit`, `source`, `observed_at`, `resolution_m`, `confidence_tier`
  (1–3) en eventueel `status` (`ok` | `suspect`).
- Coördinaten intern altijd **WGS84 (EPSG:4326)**; RD New (EPSG:28992) alleen bij import omzetten.
- Drempelregels, FWI, regressie en trendanalyse zijn **deterministische pure functies** met tests.
  AI wordt alleen gebruikt voor de uitlegknop, en het resultaat wordt gecachet.
- Geheimen (service role key, FIRMS MAP_KEY, Copernicus-client, AI-key) alleen als Worker-secret
  (`wrangler secret put`) of GitHub-secret. **Nooit** in `VITE_`-variabelen of in de repo.
- Elke Supabase-tabel heeft RLS aan en expliciete `grant`s (zie skill supabase-migratie).
- Vermeld bronnen/attributie in de UI waar licenties dat vragen (Copernicus, NASA, PDOK, ISRIC, GBIF).

## Werkwijze

- Werk in de fasen hieronder, één fase tegelijk. Begin een fase in **plan mode**: lees de relevante
  delen van `docs/SPEC.md`, stel open vragen, en laat het plan goedkeuren.
- Bij het starten of hervatten van een sessie doet een hook (`.claude/settings.json`) automatisch
  `git pull --ff-only`. Meldt die dat de pull is overgeslagen, los dat eerst op (git status) voordat
  je verder werkt, want er kunnen wijzigingen van een andere sessie op GitHub staan.
- Kleine commits met duidelijke Nederlandse berichten. Voor elke push: `npm run build` en
  `npm test` moeten slagen. Push naar `main` alleen als de gebruiker daarom vraagt of de fase af is
  en getest – elke push gaat direct live.
- Leg belangrijke keuzes vast in `docs/decisions/NNN-titel.md` (kort: context, besluit, gevolgen).
- Werk dit bestand bij als de architectuur of de fase verandert.

## Fasering

- **Fase 0 – Fundament:** TypeScript, Vitest, Hono-Worker met `/api/health`, `run_worker_first`,
  `supabase/migrations/` met PostGIS, gedeelde types, confidence-tier- en unit-helpers met tests.
- **Fase 1 – Kaart:** MapLibre GL met PDOK-achtergrond, Natura 2000-grenzen (PDOK/EEA), klik op een
  gebied → detailpaneel. Definieer wat een "perceel" is (zie open vragen).
- **Fase 2 – Weer & brandrisico:** Open-Meteo (weer, bodemtemperatuur, straling, luchtkwaliteit),
  FWI-berekening, cache-laag in Supabase met TTL's, stoplichtstatus.
- **Fase 3 – Bodem, hoogte & water:** SoilGrids (pH, CEC), PDOK/BRO-bodemkaart, AHN/Copernicus DEM,
  BRO-peilbuizen (m -mv).
- **Fase 4 – Gebieden volgen & brandhaarden:** Supabase Auth, ★ gebied volgen, "Mijn gebieden",
  FIRMS-cron met WorldCover-filter, PostGIS-clustering `GET /api/pins?bbox=`.
- **Fase 5 – Satelliet:** Copernicus Statistical API voor Sentinel-2 (NDMI, kroonvocht) en
  Sentinel-1 (relatief bodemvocht).
- **Fase 6 – DIY-sensoren:** sensorregistratie, API-sleutels (gehasht opgeslagen), `POST /api/ingest`,
  validatie/`suspect`-filter, kalibratieherinnering.
- **Fase 7 – Historie & trends:** ERA5/CAMS-backfill via GitHub Actions, trendgrafiek met band,
  regressie-voorspelling, CSV/PDF-export. Landsat-historie als laatste onderdeel (meest complex).
- **Fase 8 – AI-ecoloog:** uitlegknop, cache per [bostype + probleemtype].
- **Fase 9 – Expo-app:** offline modus, pushmeldingen.

## Open vragen (beantwoorden vóór of tijdens de betreffende fase)

- Wat is een "perceel"? (vaste rastercel, door de gebruiker getekend vlak, of punt + straal)
- Welk AI-model/welke provider voor de uitlegknop, en wie betaalt de tokens?
- Hoe ruw is de pH-KCl → pH-H₂O-omrekening (+0.6) en de 15-jarige pH-schatting? Toon ze in de UI
  als **modelschatting**, niet als meting.

## Huidige stand

**Platformombouw** (plan goedgekeurd 29-11-2026; zie `docs/decisions/003-platform.md`), op `main`, na elke
fase pushen als alle controles slagen. Fase 2 (fundament) is klaar: design system (`src/ui/`), layout met
taal en weergave, routes, en de API-testpagina op `/developers/api-test` (`/apitest` verwijst door). De
oude testhomepage en de verzamel-Action zijn verwijderd; de tabel `api_snapshots` staat nog in Supabase.
**Alleen echte data** (30-11-2026, `docs/decisions/004-echte-data.md`): geen voorbeelddata meer. Elke plek is
te bekijken (Natura 2000, nationaal park, punt met straal, eigen vlak). De browser roept de open bronnen
rechtstreeks aan (`src/data/live/`: Open-Meteo, CAMS, GBIF, BRO, PDOK, SoilGrids), zuinig en met cache.
Klaar (fases 2–7 van de platformombouw): verkennen, gebiedsdashboard met toestandsscore, periodefilter,
grafieken, soorten, kaartlagen, analyse (voorspellingen, afwijkingen, verbanden: `shared/forecast.ts`,
`shared/analysis.ts`), vergelijken, export (CSV, SVG, PNG, rapport), drempels, CSV-upload, maatregelen en
volglijst (alles in de browser), methodologie, NL/EN en licht/donker. Open: e-mailmeldingen en accounts,
bronnen via de Worker (wacht op migraties en secrets), Waterinfo, KNMI, satellieten, branden.

De API-testpagina toont de bronnen zonder sleutel, inclusief BGT-bostype (`shared/bgt.ts`:
`bgtNaarBostype()`), en kan gebieden volgen. De Worker (`worker/app.ts`) heeft `/api/health` en
`/api/knmi/*` via `guarded()`; nog niet tegen echte KNMI-antwoorden getest. Nog niet uitgevoerd in
Supabase: de budgetmigratie en de quota-migraties erna. KNMI wacht daarop en op de secrets
`KNMI_EDR_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

## Commando's

- `npm run dev` – lokale frontend (Vite)
- `npm run build` – productiebuild naar `dist/`
- `npm test` – Vitest
- `npm run check` – lint, typecheck, tests en build
- `node scripts/browsercheck.mjs` – browsercontrole tegen een draaiende `wrangler dev`
- `npx wrangler dev` – Worker + assets lokaal (na fase 0)
- Worker-secrets lokaal in `.dev.vars` (staat in `.gitignore`)
