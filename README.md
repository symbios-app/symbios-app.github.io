# Symbios – testsite

React + Vite-site die draait op Cloudflare (Workers met static assets).

De site haalt data op bij een externe API (Open-Meteo, gratis en zonder key), slaat elke meting op in
Supabase, toont de history als grafiek en analyseert de datapunten (gemiddelde, min/max, spreiding,
trend, uitschieters).

## Hoe het werkt

```
Externe API ──► getLatest() ──► Supabase (api_snapshots) ──► history + analyse
                  │  cache-lagen:
                  │   1. localStorage (deze browser, 15 min)
                  │   2. Supabase: laatste meting < 15 min oud (gedeeld door alle bezoekers)
                  │   3. pas dan een echte API-call
GitHub Action (elke 15 min) ──► scripts/collect.mjs ──► Supabase
```

- `src/lib/sources.js` – de externe bronnen. Een nieuwe bron toevoegen = één object erbij.
- `src/lib/history.js` – opslaan, history ophalen en de cache-logica.
- `src/lib/analysis.js` – de analyse; draait in de browser, dus gratis en onbeperkt.
- `supabase/schema.sql` – tabel, beveiliging (RLS) en een view met dag-statistieken.
- `wrangler.jsonc` – Cloudflare-configuratie: serveert `./dist` als single-page app.
- `.github/workflows/collect.yml` – verzamelt elke 15 minuten data, ook zonder bezoekers.

Zonder Supabase-instellingen werkt de site ook: de history wordt dan lokaal in de browser bewaard.

## API-verkenner (`/apitest`, tijdelijk)

Testpagina om de bronnen zonder API-sleutel te bekijken. Zie `docs/decisions/002-api-verkenner.md`.

| Bron | Inhoud |
|---|---|
| Open-Meteo | weer, bodem, luchtkwaliteit, historie |
| ISRIC SoilGrids | bodemeigenschappen (250 m) |
| PDOK Natura 2000 | gebiedsgrenzen |
| BRO / PDOK OGC | peilbuizen en grondwaterstanden |
| Luchtmeetnet | PM2.5, PM10, NO₂ |
| GBIF | soortwaarnemingen |
| PDOK Locatieserver | zoeken op plaats |
| BGT | bostype (loof, naald, gemengd, heide) |
| AHN, BRO Bodemkaart, EFFIS/GWIS | kaartlagen: hoogte, bodemtype, brandrisico |

## API (Worker)

| Route | Voorbeeld | Cache |
|---|---|---|
| `/api/health` | toont of secrets zijn ingesteld, niet de waarden | geen |
| `/api/knmi/stations` | stationslijst | 30 dagen |
| `/api/knmi/nearest` | `?lat=51.57&lon=5.27` | 10 min per station |
| `/api/knmi/daily` | `?station=…&from=2026-10-01&to=2026-10-31` (max. 1 jaar) | 30 dagen / 1 uur lopend jaar |
| `/api/knmi/wms` | `?layer=neerslag|verdamping|temperatuur|minimum` | 1 dag |

KNMI werkt pas met de Worker-secrets `KNMI_EDR_KEY`, `KNMI_WMS_KEY`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` en de migraties; zonder die geeft de API 503 (er wordt dan niets aangeroepen).

## Eenmalige setup

1. **Cloudflare:** Workers & Pages → Create → Import a repository → kies deze repo.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - Preview command: `npx wrangler versions upload`
2. **Supabase-project maken** op <https://supabase.com> en `supabase/schema.sql` uitvoeren in de SQL Editor.
3. **Build-variabelen in Cloudflare** (Settings → Build → Variables and secrets):
   - `VITE_SUPABASE_URL` – Project URL
   - `VITE_SUPABASE_ANON_KEY` – anon / publishable key (deze is publiek; RLS beschermt de data)
   Daarna opnieuw deployen: Vite bakt deze waarden tijdens de build in de site.
4. **GitHub Secrets voor de verzamel-Action** (repo → Settings → Secrets and variables → Actions):
   `VITE_SUPABASE_URL` en `SUPABASE_SERVICE_ROLE_KEY` (nooit in de frontend gebruiken).

## Lokaal ontwikkelen

```bash
cp .env.example .env.local   # vul je Supabase-gegevens in
npm install
npm run dev
```

## Let op

- De site is statisch. Node.js wordt gebruikt om te bouwen en in de GitHub Action, niet als server. Alles in de frontend is zichtbaar voor bezoekers, dus **geen
  geheime API-keys in `VITE_`-variabelen**. Voor API's met een geheime key: gebruik een Supabase
  Edge Function of de verzamel-Action.
- De insert-policy in `schema.sql` laat bezoekers metingen toevoegen (handig voor een testsite).
  Haal hem weg als alleen de Action mag schrijven.
