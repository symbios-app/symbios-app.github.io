# Symbios

Platform dat per natuurgebied laat zien hoe het ervoor staat: biodiversiteit, water, bodem, klimaat en
beheer, met analyse en voorspellingen. **In opbouw**; cijfers over gebieden zijn voorlopig gesimuleerd.

## Installeren

```bash
npm install
npm run dev        # lokale site (zonder API)
npm run build && npx wrangler dev   # site + API + doorverwijzingen, zoals online
```

| Commando | Doet |
|---|---|
| `npm run check` | lint, typecheck, tests en build; moet slagen vóór een push |
| `npm test` | Vitest, zonder live aanroepen |
| `node scripts/browsercheck.mjs` | controle in Chrome tegen een draaiende `wrangler dev`: toegankelijkheid, console, mobiel, oude adressen |

Elke push naar `main` wordt door Cloudflare Workers Builds gebouwd en gedeployd.

## Structuur

| Map | Inhoud |
|---|---|
| `src/app/` | routes, layout, taal en weergave |
| `src/ui/` | ontwerptokens en herbruikbare onderdelen (zie `/developers/componenten`) |
| `src/features/` | de pagina's |
| `src/data/` | gegevensmodel, voorbeeldbron en gebiedenlijst (grenzen: `node scripts/gebieden-grenzen.mjs`) |
| `src/i18n/` | Nederlands (brontaal) en Engels; het type dwingt volledigheid af |
| `src/apitest/`, `developers/api-test.html` | de API-testpagina, een aparte ingang |
| `worker/` | Hono-API onder `/api/*` met budgetbewaking |
| `shared/` | pure functies voor frontend en worker |
| `supabase/` | schema en migraties |

## Gegevens en score

Alle cijfers over gebieden zijn nu **gesimuleerd** (`src/data/mock/`): met een vaste seed, vanaf 2016, met
seizoen, trend, samenhang tussen neerslag, grondwater en bodemvocht, gaten, uitschieters en het effect van
verzonnen beheermaatregelen. De gebiedsgrenzen zijn echt (PDOK / RVO). Provincie, type en beheerder zijn
met de hand ingevuld en nog niet gecontroleerd. De app praat alleen met `DataProvider` (`src/data/`), zodat
een echte bron de voorbeeldbron later kan vervangen.

De gezondheidsscore (`shared/score.ts`) is indicatief: per meetwaarde 100 binnen een voorbeeldreferentie en
daarbuiten lineair naar 0, gemiddeld per thema over het laatste jaar, gewogen (biodiversiteit 35%, water
25%, bodem 25%, klimaat 15%). Verdachte metingen tellen niet mee.

## API-testpagina (`/developers/api-test`, tijdelijk)

Bekijkt de bronnen zonder API-sleutel (KNMI loopt via de Worker). Het oude adres `/apitest` verwijst door.
Zie `docs/decisions/002-api-verkenner.md`.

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

## Instellingen

- **Cloudflare:** build `npm run build`, deploy `npx wrangler deploy`. Geheimen alleen als Worker-secret
  (`npx wrangler secret put NAAM`), nooit in `VITE_`-variabelen of in de repo.
- **Supabase:** migraties staan in `supabase/migrations/`.
- De eerdere testsite (temperatuur Amsterdam) en de bijbehorende GitHub Action zijn verwijderd. De tabel
  `api_snapshots` en de gegevens daarin staan nog in Supabase (`supabase/schema.sql`).
