# Ontwikkelen

Dit document is voor wie aan Symbios werkt. De volledige productspecificatie staat in `docs/SPEC.md`, de werkafspraken
in `CLAUDE.md` en de keuzes in `docs/decisions/`.

## Architectuur

- **Eén Cloudflare Worker** (`wrangler.jsonc`) doet twee dingen:
  - hij levert de statische site uit `./dist` (React + Vite);
  - hij beantwoordt de API onder `/api/*` (Hono), via `assets.run_worker_first: ["/api/*"]`, met cron-triggers.
- **De browser** haalt de open bronnen zonder sleutel rechtstreeks op (`src/data/live/`), met een cache in IndexedDB
  en een rem per bron. Bronnen met een sleutel lopen alleen via de Worker.
- **Supabase** (Postgres + PostGIS) is er voor accounts, groepen, gedeelde volglijsten, waarschuwingen en
  maatregelen (met Realtime). Ook de budgetbewaking staat in Supabase. Elke tabel heeft RLS en expliciete rechten.
- **Uitrol:** elke push naar `main` wordt door Cloudflare Workers Builds gebouwd (`npm run build`) en uitgerold
  (`npx wrangler deploy`).

## Mappen

```
src/app/             routes (pagina's laden lazy), layout, taal/weergave, useAsync
src/ui/              tokens.css, ui.css, dashboard.css, components.tsx, PeriodPicker, tones
src/charts/          TimeChart, Scatter, Sparkline, export (CSV/SVG/PNG)
src/data/            types, variables (+ SOURCES), areas (gebiedsverwijzingen, zoeken), local (browseropslag), items
  live/              open bronnen vanuit de browser: http (cache + rem), weather, grid, gbif, bro, soil, refresh
  remote/            Supabase: account, groepen, gedeelde gegevens
src/features/        home, explore, dashboard, compare, mine, report, about, developers, docs, account, settings, map
src/i18n/            nl.ts is de bron; en.ts heeft hetzelfde type
src/apitest/         de API-testpagina (aparte ingang, tijdelijk)
shared/              pure functies voor frontend en Worker: score, forecast, reconstruct, fwi, contrast, region,
                     aggregate, monthly, analysis, csv, threshold, fresh, geo, dates
worker/              Hono-API + cron: routes/, sources/, lib/ (guard)
supabase/migrations/ SQL-migraties
docs/                SPEC.md, decisions/, nl/ en en/ (deze documentatie)
changelogs.md        wat er per versie veranderde (Engels); changelogs.nl.md is het Nederlands
tests/               Vitest-tests, met nagebootste bronnen in tests/fakeSources.ts
scripts/             browsercheck.mjs, livecheck.mjs
```

## Commando's

| Commando | Wat |
| --- | --- |
| `npm run dev` | Lokale frontend (Vite) |
| `npm run build` | Productiebuild naar `dist/` |
| `npm test` | Vitest, zonder echte aanroepen |
| `npm run lint` / `npm run typecheck` | ESLint en TypeScript |
| `npm run check` | Lint, typecheck, tests en build |
| `npx wrangler dev --port 8787 --ip 127.0.0.1` | Site, API en doorverwijzingen lokaal |
| `node scripts/browsercheck.mjs` | Alle pagina's: axe (WCAG AA), console, telefoon en desktop, licht en donker |
| `node scripts/livecheck.mjs [map] [pad]` | Eén gebiedspagina met de echte bronnen (zuinig gebruiken) |

`browsercheck.mjs` neemt met `PAGES=/a,/b` alleen die pagina's. In Git Bash moet dan eerst `MSYS_NO_PATHCONV=1`,
anders wordt `/` een pad. Worker-secrets voor lokaal gebruik staan in `.dev.vars` (niet in Git).

## Werkwijze

- **Voor elke push** moeten lint, typecheck, `npm test`, `npm run build` en de browsercontrole slagen. Een push naar
  `main` gaat direct live.
- **Tests gebruiken nagebootste antwoorden.** Met echte bronnen controleer je alleen gericht, want Open-Meteo heeft
  een daglimiet.
- **Weinig geheugen:**
  - draai controles na elkaar;
  - Vitest met hoogstens twee werkers (`--maxWorkers=1` op een krappe machine);
  - stop `wrangler dev` na gebruik.
- **Keuzes vastleggen:** in `docs/decisions/NNN-titel.md` (context, besluit, gevolgen).
- **Documentatie:** pas de documentatie (`docs/nl/` en `docs/en/`) aan als een functie verandert. Beide talen
  hebben dezelfde bestanden; een test controleert dat.
- **Changelogs:** elke aanpassing komt in `changelogs.nl.md` en `changelogs.md` (zelfde versies en punten), met erbij
  wie erom vroeg: een rol zoals de developer, een gebruiker of een expert, geen naam. De site toont deze bestanden onder
  `/documentatie/changelogs` en `/developers/changelogs`.
- **Componenten:** een nieuwe bouwsteen in `src/ui/components.tsx` komt ook op `/developers/componenten`; een test
  controleert dat.

## Codeerregels

- **TypeScript** voor alle nieuwe code.
- **Elk datapunt** draagt een waarde, eenheid, bron, tijdstip, resolutie en betrouwbaarheidsniveau (1–3), en
  eventueel een status (`ok` of `suspect`).
- **Coördinaten** intern altijd in WGS84 (EPSG:4326). RD New (EPSG:28992) wordt alleen bij import omgezet.
- **Eenheidsconversies** staan op één plek, met tests.
- **Rekenwerk** (score, drempels, FWI, regressie, trends, voorspellingen, de uitleg bij vergelijken) bestaat uit
  deterministische pure functies met tests.
- **Geen verzonnen data.** Testgegevens staan alleen in `tests/`.
- **Elke plek** werkt even goed: nieuwe functies werken op een `Area` uit `resolveArea()`, niet op een vaste lijst.
  Ook buiten Nederland: gebruik de kaders in `shared/region.ts` om bronnen over te slaan die daar niets hebben.
- **Teksten:** `src/i18n/nl.ts` is de bron; `en.ts` moet hetzelfde type hebben. Schrijf eenvoudig Nederlands.
- **Bronvermelding** in de interface waar licenties dat vragen.

## Budgetbewaking

Zie `docs/decisions/001-budgetbewaking.md`. De gratis limieten van Cloudflare en Supabase zijn hard.

- **Cloudflare Workers Free:**
  - 100.000 requests per dag;
  - 10 ms CPU per aanroep;
  - 50 externe subrequests per aanroep;
  - hoogstens 5 cron-triggers.
- **Supabase Free:** 500 MB.
  - Bewaar geen uurlijkse ruwe data voor jaren.
  - Historie gaat van uur naar dag (2 jaar) naar maand.
  - Meetwaarden staan in `real`-kolommen.
- **In de Worker** gaat elke externe call via `guarded()` uit `worker/lib/guard.ts`. Coördinaten in cachesleutels
  gaan via `gridKey()`.
- **Een nieuwe bron** krijgt eerst een rij in `api_quota`, op ongeveer de helft van de officiële limiet.
- **Een nieuwe groeiende tabel** krijgt de trigger `refuse_when_frozen` en een rij in `retention_policy`.
- **Grenzen** in `api_quota` en `storage_guard` gaan nooit omhoog zonder overleg.

In de browser heeft elke bron een rem (`src/data/live/http.ts`): minimale tijd tussen aanvragen en hoogstens een
paar tegelijk, plus een cache met een vaste bewaartijd per soort gegeven (zie [Gegevens](gegevens.md)).

## Een bron toevoegen

1. Kijk of de bron zonder sleutel en met CORS werkt. Dan mag hij in de browser (`src/data/live/`), anders alleen in
   de Worker (`worker/sources/`).
2. Geef de bron een rem in `http.ts` (`LIMITS`) of een rij in `api_quota`.
3. Cache volgens de bewaartijden in `docs/SPEC.md` §4. Voor coördinaten gebruik je `gridKey()` of vaste
   modelpunten.
4. Zet de bron in `SOURCES` en op de pagina Bronnen (`about.rows` en `about.facts` in `src/i18n/extra.*.ts`), met
   licentie en beperkingen.
5. Schrijf tests met een nagebootst antwoord in `tests/fakeSources.ts`.
6. Weet waar de bron geldt. Gebruik dan de kaders in `shared/region.ts`, zodat Symbios hem daarbuiten niet vraagt.
7. Roept de browser de bron aan, zet de host dan in `connect-src` in `public/_headers`; anders blokkeert de
   browser hem (`tests/headers.test.ts` controleert de datalaag).

## Supabase

- **Migraties** staan in `supabase/migrations/`. Elke tabel heeft RLS aan en expliciete `grant`s.
- **Accounts:** e-mail (eenmalige link) en Google. Groepen werken met een uitnodigingscode.
- **Nog handmatig door de beheerder:** de Auth-URL's, de Google-provider en eigen SMTP (zie
  `docs/decisions/005-groepen.md`).
- **Beheerders** staan in `public.admins`. Die rij zet je met de hand in de SQL Editor, niet in een migratie:
  `insert into public.admins (user_id) select id from auth.users where email = '…';`. De beheerfuncties
  (`admin_overview`, `admin_set_quota`, `admin_set_storage`) controleren zelf `is_admin()`.

## Beveiliging

Zero trust: elk verzoek wordt gecontroleerd, niemand krijgt meer dan nodig (`docs/decisions/026-zero-trust.md`).

- **Website:** `public/_headers` met een Content-Security-Policy (alleen scripts van de site, geen inline scripts,
  gegevens alleen van de bekende bronnen), `X-Frame-Options: DENY`, HSTS en `nosniff`. Tekst uit een bron die
  Leaflet als HTML toont, gaat altijd door `escapeHtml()`.
- **Worker:** beveiligingsheaders op elk antwoord, geen aanroepen van andere sites, een grens per adres (Cloudflare
  rate limiting) en kleine, gecontroleerde invoer. De harde grens voor externe bronnen is de budgetbewaking, die
  dichtgaat als er iets ontbreekt.
- **Database:** bezoekers (`anon`) hebben op geen enkele tabel rechten; ingelogde gebruikers alleen op hun eigen
  tabellen, met RLS. Functies zijn standaard dicht. Realtime loopt via privékanalen (`user:<id>`, `group:<id>`)
  met een melding zonder inhoud; wie een kanaal mag horen staat in een policy op `realtime.messages`.
- **Geheimen** alleen als Worker-secret; `/api/health` zegt wat werkt, niet welke sleutels er zijn.

## Toegankelijkheid en ontwerp

- **WCAG 2.2 AA:** de browsercontrole draait axe op elke pagina, in licht en donker, op telefoon en desktop.
- **Ontwerp** zoals apple.com en iOS (`docs/decisions/006-ios-ontwerp.md`, `007-apple-ontwerp.md`):
  - neutrale vlakken, een groene tintkleur, en een kleur per onderwerp;
  - Inter met optische maten;
  - rustige effecten, met minder beweging als de gebruiker dat vraagt.
