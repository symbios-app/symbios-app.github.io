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

- **Frontend:** twee losse Vite-ingangen: het platform (`index.html` → `src/main.tsx`, React Router) en
  de API-testpagina (`developers/api-test.html` → `src/apitest/`). Kaarten met **Leaflet** (niet MapLibre,
  zie `docs/decisions/003-platform.md`), grafieken als eigen SVG met `d3-scale`/`d3-shape`.

Mappenstructuur (groei hier naartoe, niet alles in één keer):

```
src/app/             routes (pagina's laden lazy), layout, taal/weergave, useAsync
src/ui/              tokens.css, ui.css, dashboard.css, components.tsx (Card, KpiTile, Tabs, ChartFrame …)
src/charts/          TimeChart, Scatter, Sparkline, export (CSV/SVG/PNG)
src/data/            types, variables (+ SOURCES), areas (gebiedsverwijzingen), local (browseropslag),
  live/              open bronnen vanuit de browser: http (cache + rem), weather, grid, gbif, bro, soil
src/features/        home, explore, dashboard, compare, mine, report, about, developers, docs
src/i18n/            nl.ts is de bron; en.ts moet hetzelfde type hebben
src/apitest/         de API-testpagina (tijdelijk, niet hergebruiken)
worker/              Hono-API + cron (TypeScript)
  routes/            één bestand per resource (pins, areas, ingest, layers …)
  sources/           één bestand per externe databron (zie skill nieuwe-databron)
  lib/               units.ts, confidence.ts, cache.ts, fwi.ts, regression.ts, geo.ts
shared/              types en pure functies die frontend, worker en app delen
supabase/migrations/ SQL-migraties (zie skill supabase-migratie)
docs/                SPEC.md, beslissingen (docs/decisions/*.md), documentatie in nl/ en en/ (zelfde bestanden)
changelogs.md        wat er per versie veranderde (Engels); changelogs.nl.md is het Nederlands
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

## Zero trust (verplicht – zie docs/decisions/026-zero-trust.md)

- `anon` heeft op geen enkele tabel rechten; geef alleen expliciet wat nodig is. Functies zijn standaard dicht.
- Realtime alleen via privékanalen (`user:<id>`, `group:<id>`, trigger `announce_change`), nooit `postgres_changes`.
- Website: CSP in `public/_headers` (geen inline scripts; een nieuwe bron in de browser → host in `connect-src`).
  Tekst uit een bron die als HTML in Leaflet komt altijd via `escapeHtml()`.
- Worker: headers, geen `cross-site`, grens per adres (`ratelimits` in `wrangler.jsonc`), invoer klein en gecontroleerd.

## Bij elke aanpassing (verplicht – zie docs/decisions/035-changelogs.md)

1. **Vraag wie het aanvroeg**, vóór je begint, ook bij iets kleins: "Door wie is deze aanpassing aangevraagd?" via
   `AskUserQuestion`, met als opties de developer, een gebruiker en een expert (iets anders typen kan altijd). Het gaat om
   een **rol**, geen naam: de changelogs zijn openbaar. Eén keer per opdracht; niet als het al in de vraag staat. Nooit
   raden of uit git of het account halen. Verschillende aanvragers in één opdracht: per punt de juiste.
2. **Changelogs** in `changelogs.md` (Engels) én `changelogs.nl.md` (Nederlands), in dezelfde commit als de aanpassing:
   - een nieuwe versie bovenaan per opdracht: V3.5 → V3.6; alleen bij een grote vernieuwing V4.0;
   - onder de kop de datum: `## V3.6:` en daaronder `<!-- 2026-12-14 -->`;
   - korte punten in gewone taal over wat de bezoeker merkt, met de aanvrager erachter:
     `- added … (requested by a user)` en `- … toegevoegd (aangevraagd door een gebruiker)`;
   - zelfde versies en evenveel punten in beide talen. Oude versies pas je niet meer aan.
3. **Componentenpagina** (`src/features/developers/Components.tsx`): een nieuwe of veranderde bouwsteen uit `src/ui/` staat
   daar met een voorbeeld.
4. **Alle andere documentatie die het raakt:** `docs/nl/` en `docs/en/` (gebruik, gegevens, berekeningen, ontwikkelen, api),
   de pagina Bronnen, `README.md`, een besluit in `docs/decisions/`, de skills in `.claude/skills/` en dit bestand.

`tests/docs.test.tsx` en `tests/components-page.test.ts` controleren wat te controleren is (talen gelijk, aanvrager bij elk
punt, elke bouwsteen op de pagina); of de tekst klopt, controleer je zelf.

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
- Geheimen (WORKER_TOKEN, FIRMS MAP_KEY, Copernicus-client, AI-key) alleen als Worker-secret
  (`wrangler secret put`) of GitHub-secret. **Nooit** in `VITE_`-variabelen of in de repo.
- Elke Supabase-tabel heeft RLS aan en expliciete `grant`s (zie skill supabase-migratie).
- Vermeld bronnen/attributie in de UI waar licenties dat vragen (Copernicus, NASA, PDOK, ISRIC, GBIF).

## Werkwijze

- Werk in de fasen hieronder, één fase tegelijk. Begin een fase in **plan mode**: lees de relevante
  delen van `docs/SPEC.md`, stel open vragen, en laat het plan goedkeuren.
- Bij het starten of hervatten van een sessie doet een hook (`.claude/settings.json`) automatisch
  `git pull --ff-only`. Meldt die dat de pull is overgeslagen, los dat eerst op (git status) voordat
  je verder werkt, want er kunnen wijzigingen van een andere sessie op GitHub staan.
- Kleine commits met duidelijke Nederlandse berichten. Voor elke push: lint, typecheck, `npm test`,
  `npm run build` en de browsercontrole moeten slagen. De gebruiker wil dat je dan zelf commit en
  pusht naar `main`, zonder te vragen – elke push gaat direct live.
- **Geen verzonnen data.** Wat geen open bron heeft, toon je niet (of als lege staat met uitleg).
  Testgegevens alleen in `tests/` (`tests/fakeSources.ts`), nooit in de site.
- Elke plek moet even goed werken als een Natura 2000-gebied: nieuwe functies werken op een `Area`
  uit `resolveArea()`, niet op een vaste gebiedenlijst.
- Zuinig met externe bronnen tijdens het ontwikkelen: tests gebruiken nagebootste antwoorden; met echte
  bronnen alleen gericht controleren (`scripts/livecheck.mjs` of één pagina). Open-Meteo heeft een
  daglimiet die de gebruiker zelf ook gebruikt.
- Deze machine heeft weinig geheugen (8 GB, vaak < 1 GB vrij). Draai controles na elkaar, niet
  tegelijk; stop je eigen `wrangler dev`/`vite preview` na gebruik. Vitest draait met max. 2 werkers.
- Leg belangrijke keuzes vast in `docs/decisions/NNN-titel.md` (kort: context, besluit, gevolgen).
- Werk dit bestand bij als de architectuur of de fase verandert.

## Fasering

De oorspronkelijke fases hieronder lopen door elkaar met de platformombouw (zie Huidige stand): een
deel van fase 1–4 en 7 is in de browser al gebouwd met open bronnen; wat nog ontbreekt is vooral de
server-kant (Worker, Supabase, cron, auth).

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

- Wat is een "perceel"? In de frontend is een gebied nu een verwijzing (`src/data/areas.ts`):
  `n2000~naam`, `park~naam`, `punt~lat,lon,straal` of `vorm~…` (getekend vlak). Voor de Copernicus-
  Statistical API is nog te kiezen hoe dat op percelen/rastercellen wordt afgebeeld.
- Welk AI-model/welke provider voor de uitlegknop, en wie betaalt de tokens?
- Hoe ruw is de pH-KCl → pH-H₂O-omrekening (+0.6) en de 15-jarige pH-schatting? Toon ze in de UI
  als **modelschatting**, niet als meting.

## Huidige stand

**Platformombouw** (29/30-11-2026, `docs/decisions/003-platform.md` en `004-echte-data.md`): klaar en live.
- **Alleen echte data**, rechtstreeks uit de browser (`src/data/live/`): Open-Meteo/ERA5 (weer, bodem,
  sinds 2016), CAMS (NH₃, NO₂, PM2,5, sinds 2022), GBIF, BRO-peilbuizen, PDOK (grenzen, zoeken, kaart),
  SoilGrids, Photon/OpenStreetMap (zoeken en kaart buiten NL). Antwoorden in IndexedDB bewaard, per bron een rem, bij 429
  wachten en opnieuw.
- **Wereldwijd** (`docs/decisions/010-wereldwijd-en-vergelijken.md`): elke plek op aarde werkt. `shared/region.ts` heeft de
  kaders (`NETHERLANDS`, `CAMS_EUROPE`): BRO en PDOK-grenzen alleen in NL, ammoniak alleen in Europa, buiten Europa NO₂/PM2,5
  uit CAMS wereld (±45 km). Tijdzone van de plek (`timezone=auto`), groeiseizoen per halfrond, FWI-daglengte per breedte.
  **Meer wereldwijde bronnen** (`031-wereldwijd-meer-bronnen.md`, in fasen): beschermde gebieden overal uit de WDPA
  (`src/data/live/wdpa.ts`, kaartlaag `src/features/map/protectedLayer.ts`, verwijzing `wdpa~<site_id>`, soort `protected`;
  niet-commercieel, niet downloadbaar, bron met maand/jaar en link). Verkennen begint bij de bezoeker: precies als dat al
  mag, anders ongeveer via `GET /api/plek` (Worker, `request.cf`, afgerond op 0,1°, niets bewaard); knop Naar mijn locatie.
  Peilbuizen uit BRO (NL), Hub'Eau (FR) en USGS (VS) achter één `loadWells` (`src/data/live/wells.ts`, kaders `FRANCE`/`USA`);
  rivierafvoer uit GloFAS (`src/data/live/river.ts`, `shared/river.ts`: proef op 5 × 5 cellen, ≥ 10 m³/s binnen 5 km), laadt na het weer.
  Hoogte, helling en ligging op Bodem (`shared/terrain.ts`, Copernicus DEM via de Open-Meteo Elevation API, ≤ 100 punten).
  Met sleutel via de Worker: luchtmeetstations buiten NL uit **OpenAQ** (`GET /api/air`, `OPENAQ_KEY`) en brandhaarden uit
  **NASA FIRMS** (`GET /api/fires?bbox=`, `FIRMS_MAP_KEY`, VIIRS NOAA-20/21, 10 dagen; `shared/fires.ts`). Meetstations tellen
  als eigen optionele maatstaf naast het model in de score (dag t/m maand); brandhaarden staan alleen op de kaart, niet in de
  score (gebruiker, 11-12-2026). Zonder sleutel staan ze uit (`/api/health` → `air`, `fires`).
- **Pagina's:** `/` start (zoeken, onder de grond de tools), `/hoe-werkt-het`, `/tools/:tool` (eerst een plek, dan naar het dashboard;
  Excel-export op de pagina zelf), `/gebieden` verkennen (zoeken, klikken, tekenen, 184 beschermde gebieden),
  `/gebieden/:ref` dashboard (score, thema's, soorten, grafieken, kaart, Analyse, Beheer),
  `/gebieden/:ref/rapport` (afdrukken/PDF), `/vergelijken`, `/mijn`, `/instellingen`, `/inloggen`,
  `/auth/terug`, `/groep/:code` (uitnodiging), `/bronnen` (per bron wat, waar, periode, licentie, meetwaarden; `/methodologie` verwijst door), `/documentatie[/:pagina]` (docs/nl of docs/en), `/developers`,
  `/developers/componenten`, `/developers/changelogs`, `/developers/api-test` (alleen beheerders en wie in Mijn Symbios "ontwikkelaar" aanzet,
  `user_metadata.developer`, alleen weergave; `030-developers-alleen-voor-ontwikkelaars.md`), `/beheer` (alleen beheerders, zie `017-beheer.md`) (`/apitest` verwijst door via `public/_redirects`).
- **Rekenwerk in `shared/`** (met tests): `score.ts` (lucht tegen advieswaarden, water/bodem/droogte
  tegen eerdere jaren), `aggregate.ts`, `monthly.ts`, `forecast.ts` (standaard "automatisch": seizoen en nawerking, aangevuld met trend/Holt-Winters waar die bij de toets duidelijk beter waren; toets op tot 48 eerdere momenten, band geijkt op die toets; zie `docs/decisions/008-voorspellen.md`; de dagen van de lopende maand tellen mee via `nowcast`, zie `014-lopende-maand.md`, ook de verwachte dagen via `partialAhead`, zie `016-weersverwachting-in-voorspelling.md`), `fwi.ts` (brandrisico), `reconstruct.ts` (eerdere maanden berekenen uit een verband, zie `009-meer-reeksen-en-terugrekenen.md`),
  `analysis.ts` (afwijkingen, correlaties), `contrast.ts` (uitleg bij vergelijken: dalen/pieken/timing/samenhang,
  tekst per soort meetwaarde in `src/features/compare/explain.ts`), `region.ts`, `csv.ts` (upload), `threshold.ts`, `geo.ts`,
  `soil.ts` (textuurklasse USDA, C/N), `ammonia.ts` (kritisch niveau per plek), `ellenberg.ts` (wat de planten zeggen:
  Ellenberg-waarden van Tichý e.a. 2023 in `public/data/ellenberg.json`, gemaakt met `scripts/ellenberg.mjs`; zie `019-ellenberg.md`), `relations.ts` (33 mogelijke verbanden tussen meetwaarden, per plek getoetst met vertraging in
  `lagged.ts`, verwachting via het verband, uitkomst beter/niet beter/slechter met reden; zie `025-verbanden-per-plek.md`).
- **Score**: alleen bronnen dichtbij genoeg (peilbuis ≤ 500 m buiten het gebied, modelcel ≤ 1 cel) en alleen
  actuele metingen (`shared/fresh.ts`: hoogstens een week oud, dagscore de laatste dag); per dag/week/maand/jaar.
  NO₂/PM2,5 tegen een grens geschaald naar de vensterlengte (`referenceFor`), ammoniak 1 of 3 µg/m³ per plek uit de wilde
  korstmossen en mossen in GBIF (`shared/ammonia.ts`, `018-ammoniak-per-plek.md`; grafieken en tegels via `useGuideline`); neerslagtekort
  alleen in het groeiseizoen; ondergrens voor de spreiding; trend alleen over maatstaven die er een jaar eerder ook
  waren. Water = grondwater (alle putten ≤ 500 m, tot vijf, elk tegen eigen jaren en gemiddeld via `combine`; meting tot 92 dagen
  oud) + neerslagoverschot + bodemvocht diep (wortelzone, overal) + rivierafvoer (waar een rivier is); klimaat en weer = neerslagtekort (groeiseizoen) + brandrisico (FWI tegen 11,2, hele jaar). **Weergave standaard de echte waarde** (per thema de slechtste maatstaf met grens of gewoonlijk; oordeel en "x van y goed"), 0–100 als instelling (`useScoreAs`, `Condition.tsx`; `021-score-en-vooruitkijken.md`). Zolang een bron laadt tonen alle scorevlakken een laadcirkel; een uitgevallen bron wordt apart gemeld.
- **Eigen gegevens**: zonder account in `localStorage`; met account (Supabase Auth, optioneel) in Supabase,
  persoonlijk of gedeeld met een groep, live bijgewerkt via Realtime (`src/data/items.ts`, `src/data/remote/`,
  `docs/decisions/005-groepen.md`). Uploads blijven in de browser.
- **Omgevingskaarten** (klimaat, lucht, bodem): raster van modelpunten, fijner bij inzoomen, zoomgrenzen
  volgens de modelresolutie; weergave in `/instellingen`. Vaste kleurschaal (`fixedScale.ts`): gelijk bij inzoomen en
  schuiven, opnieuw bij een andere meetwaarde, een ander moment of nieuwere modeltijd.
- Alle keuzes (tab, periode, analyse, vergelijking) staan in de URL. **Eén tijdkeuze** boven de tabbladen (`periode`: dag t/m
  alles of eigen data) stuurt toestand, tegels, kaart, soorten en grafieken (`useDashboardState.ts`: `windowOf`, `periodOfTime`,
  `chartRangeOf`; `029-een-tijdkeuze.md`). Een grafiek kan een eigen periode hebben (`tijd-<variabele>`, label "Aangepast" met
  knop terug). Zonder keuze in de URL geldt `defaults.period` uit Instellingen → Geavanceerd (standaard een week, `015`).
  Stap, advieswaarden en maatregelen staan in het menu Weergave (alleen op thematabbladen).
- **Opbouw dashboard** (`029`): overzicht = toestand met reden, thema's, wat speelt mee, kaart, ingeklapte opbouw (met de
  toestand in eerdere jaren). Op een themablad zijn de tegels knoppen die de ene grafiek eronder kiezen (`grafiek`);
  "Eerdere jaren" is een schakelaar in die grafiek (`jaren=aan`). Tabel en export onder "Meer". Verkennen: op een telefoon
  de kaart direct onder het zoekveld, straal pas na een plek, tekenen onder "Meer opties". Vergelijken: eerst plekken.
- **Wat speelt mee** (overzicht, onder de thema's): één regel per maatstaf die aandacht vraagt of slechter wordt, met één zin:
  "Verbetert waarschijnlijk komende week, omdat er meer wind verwacht wordt" / "Zal waarschijnlijk niet verbeteren komende week", over
  **dezelfde lengte als het scorevenster**. Verbanden **per plek gezocht** (`shared/lagged.ts`, `shared/relations.ts`): vaste lijst
  mogelijke oorzaken, getoetst met vensters zonder seizoen en vertraging 0/1 week/2 weken/1 maand (straks = c + φ·nu + b·oorzaak,
  t ≥ 3, partiële r ≥ 0,2). Verwachting: eigen weersverwachting, anders via het verband, anders de maandvoorspelling; beoordeeld
  als de score (`025-verbanden-per-plek.md`). Niets te melden = geen blok. In de analyse alle verbanden in een tabel. **Houd teksten kort**: de gebruiker wil geen uitleg die niets toevoegt. De verwachting komt uit dezelfde
  Open-Meteo-aanvraag die de laatste dagen aanvult (`past_days=7&forecast_days=7`, één aanroep) en staat los in `Series.outlook`;
  lucht (CAMS) 4–5 dagen in dezelfde aanvraag als de metingen. In grafieken per dag als stippellijn; nooit in de score.
- **Datums**: nooit een jaar van twee cijfers ("dec 26" leek 26 december); weken als "30 nov – 6 dec 2026"; losse labels met
  hoofdletter (`src/charts/format.ts`). "Vandaag" is de kalenderdag van de kijker (`localToday`), niet die in UTC.
- **Ontwerp** in de stijl van de vallei (`docs/decisions/011-vallei-ontwerp.md`): lila lucht en marineblauw (licht),
  nacht (donker), DIN-achtige koppen; startpagina = de vallei over het hele scherm en bij scrollen grondlagen.
  De vallei gaat over in de grond als een doorsnede: gras in de stijl van de illustratie over de onderrand, een golvend
  bodemoppervlak, wortels in plukjes eronder (`012-de-grond-in.md`); zode, wortels en steentjes komen uit
  `scripts/grond-svg.mjs`, niet met de hand bewerken. Verder zoals apple.com (`007-apple-ontwerp.md`): rustige vlakken, kleur per onderwerp (`src/ui/tones.tsx`),
  zwevende glazen tabbladen in drie groepen (Overzicht | thema's | Analyse en Beheer), rustige effecten; bediening zoals iOS
  (`006-ios-ontwerp.md`). Soorten en waarnemingen zijn donkergeel (toon `bloom`).
- **Meetwaarden**: 19 reeksen (ERA5: tien dagvelden in één aanvraag; daaruit ook neerslagtekort, neerslagoverschot en
  brandrisico/FWI. Laagste temperatuur en zonneschijn in een tweede aanvraag die pas laadt op Klimaat en weer, met tegels
  vorstdagen en langste droge periode, `shared/climate.ts`, 028), plus eigen uploads in de Analyse-tab. Te korte reeksen (< 24 maanden) worden teruggerekend uit het
  sterkste verband met weer/bodem/lucht, alleen bij een eerlijke toets met R² ≥ 0,5. Geen pH-reeks zonder eigen metingen.
  Bodem: SoilGrids levert in één aanvraag tien eigenschappen op zes diepten tot 2 m (tegels + profiel).
- **Changelogs** (`035-changelogs.md`): 30 versies achteraf ingedeeld (beta1 t/m V3.4), daarna per opdracht een versie met
  aanvrager; `src/features/docs/Docs.tsx` leest de bestanden in de hoofdmap voor `/documentatie/changelogs` en `/developers/changelogs`.
- **Documentatie**: `docs/nl/` en `docs/en/` (overzicht, gebruik, gegevens, berekeningen, ontwikkelen, api); een test eist
  dezelfde bestanden en hoofdstukken in beide talen en kloppende links. Werk ze bij als een functie verandert.
- **Notatie en grafieken** (`027-grafieken-en-notatie.md`): getallen en eenheden altijd via `formatValue`/`unitText` uit
  `src/charts/format.ts` (komma in NL, punt in EN, `%` direct erachter); `TimeChart` vraagt een astitel (`yLabel`); tijdas
  alleen maandnamen (jaar bij januari als > 12 maanden, dagen onder 62 dagen); band vast 95%; afwijkingen vanaf z 2 met
  "Hoe bijzonder"; bronregel "Bron: metingen – BRO". As vanaf 0, behalve temperatuur, pH, NAP en luchtdruk (`startsAtZero`,
  `032-assen-en-soortenrijkdom.md`).
- **Soorten bij weinig waarnemingen** (032): Chao1 in `shared/richness.ts`; onder 70% gemeld → "Weinig waarnemingen: waarschijnlijk
  minstens … soorten" bij het aantal, schatting als stippellijn in de grafiek (`Series.estimate`).
- **Eerlijke teksten en laden** (`033-eerlijke-teksten-en-sneller-laden.md`): oorzaken die we niet meten als "Mogelijke
  oorzaken", verwachtingen als verwachting, sterktewoorden volgen het getal (met teken); vergelijken kent het halfrond en
  de evenaar. Rem: na een 429 wacht de hele rij van een bron, daarna één tegelijk en ≥ 2 s ertussen. GBIF: één aanvraag
  per jaar voor maanden én soorten (`yearFacets`), groepen `nature` en `species`. Water wacht niet op de andere putten
  (alleen de score, `membersLoading`). Vergelijken toont elke plek zodra die binnen is. Analyse bewaart maandreeksen en
  weekafwijkingen per reeks (geen Web Worker nodig).
- **Instellingen** (`034-instellingen.md`): alles in `Defaults` (`src/data/local.ts`). Grafieken (as vanaf 0 of rond de waarden,
  verwachting, meetstation, Eerdere jaren standaard), eenheden (°F, m/s, Beaufort, mph, inch via `shared/units.ts` en
  `shownAs`/`formatValue` in `format.ts`; getal en eenheid altijd samen; score en CSV metrisch), grondwater t.o.v. NAP (alleen
  BRO, `useShownSeries`; score met de diepte), kaartachtergrond luchtfoto (PDOK/EOX) en lagen standaard aan/uit, tekstgrootte,
  minder beweging en **Meer details** (`<Detail>`/`useDetails()`: technische regels standaard verborgen). Score: luchtgrenzen
  WHO 2021 (standaard), EU 2030 of EU nu (`AIR_LIMITS`) en gewicht per thema 0–100 (`HealthOptions.weights`); afwijkend →
  "Eigen score-instellingen" bij de toestand en in het rapport (`customScore`, `useScoreSettings` in `useHealth.ts`).
- **Zoeken, kaart, uitleg en natuurtypen** (`036-zoeken-kaart-natuurtypen.md`): zoeken geeft natuurgebieden eerst (eigen namen,
  WDPA op naam), dan plaatsen op grootte (`RANKS` in `src/data/areas.ts`); bij een land/provincie de grootste WDPA-gebieden
  (`largestSites`, vooraan als het land precies zo heet); Enter = bovenste (`topOf`). Klik op de kaart zoomt niet; een land opent
  als kader (`kader`) met de grootste gebieden in beeld. Scrollwiel op Verkennen altijd, elders pas na een klik (`wheel`).
  Overzicht: "Wat wil je weten?" (`Questions.tsx`); per thema een regel waarom (`t.why`). Biodiversiteit: natuurtypen
  (`NatureTypes.tsx`, `src/data/live/naturetypes.ts`): habitattypen van BIJ12 (N2000 vooraf in `public/data/habitattypen.json`
  via `scripts/habitattypen.mjs`, elders in NL live per kader) en landbedekking uit WorldCover-tegels geteld binnen de grens
  (`shared/landcover.ts`). De rij per bron kent voorrang (`priority` in `http.ts`): GBIF eerst wat de score nodig heeft.
- **Tools en Hoe werkt het** (`037-tools-en-hoe-werkt-het.md`): onder de grond op de startpagina per laag een groep tools
  (`TOOLS`/`TOOL_GROUPS` in `src/features/tools/tools.ts`, teksten in `src/i18n/tools.*.ts`); een tool vraagt een plek en gaat dan
  naar tabblad plus anker (`useHashScroll`). Excel: eigen .xlsx-schrijver `src/charts/xlsx.ts`, bladen uit `workbook.ts`. Een
  nieuwe tool krijgt een rij in `TOOLS` en een anker op het dashboard. Bekende gebieden staan op Verkennen (`featured.ts`).
- Laatste stand: 470 tests groen, browsercontrole schoon (ook onder wrangler dev met de echte headers; axe, aanraakdoelen
  van 44 px op een telefoon).

**Supabase:** alle migraties zijn uitgevoerd (budgetbewaking, quota, groepen, beheer, minste rechten, Realtime-kanalen). Beheerders staan in
`public.admins` (met de hand gezet, niet in de repo). Nog handmatig door de
gebruiker: Auth-URL's, Google-provider en eigen SMTP (zie `docs/decisions/005-groepen.md`).

**Satelliet** (`022-satelliet.md`): Sentinel-2 groenheid (NDVI) en kroonvocht (NDMI) per maand via `POST /api/satellite`
(Worker, Copernicus Statistical API, token alleen in het geheugen, kosten vooraf gereserveerd in `guarded()`; rekenwerk in
`shared/satellite.ts`). De site laadt het alleen op Biodiversiteit en Analyse, en alleen als `/api/health` de sleutels meldt.

**Kaartlagen leefgebied** (`028-meer-gegevens.md`): op de gebiedskaart één laag van de bron zelf (`src/features/map/overlays.ts`,
URL `kaartlaag`): BRO-bodemkaart, BIJ12-habitattypen, Natuurnetwerk Nederland, BRP-landbouwpercelen en RIVM-stikstofdepositie (alleen NL),
ESA WorldCover, WDPA-beschermde gebieden en GFW-boomkroonverlies v1.11 (wereld). Klik →
GetFeatureInfo via de rem `kaartinfo`, door `escapeHtml()`. Eigen legenda's met de kleuren van de bron.

**Meetstations lucht** (`024-luchtmeetnet.md`, `031`): in Nederland de daggemiddelden van het dichtstbijzijnde
achtergrondstation van Luchtmeetnet (≤ 25 km, laatste 5 weken), elders OpenAQ; tweede lijn naast CAMS op Lucht en een eigen
maatstaf in de score (dag, week, maand).

**Oppervlaktewater** (028 stap 4): op de tab Water in Nederland de laatste meting (watertemperatuur, waterstand t.o.v. NAP,
troebelheid) bij het dichtstbijzijnde meetpunt van Rijkswaterstaat (≤ 10 km), via `GET /api/water/:code` (DD-API 2.0 kent
geen CORS; `guarded()`, bron `rws`, 20/min en 1000/dag zonder officiële limiet). Meetpunten die nog meten in
`public/data/rws-meetpunten.json` (`scripts/rws-meetpunten.mjs`, af en toe opnieuw). Geen reeks, niet in de score.

**Weerarchief in stukken** (`023-archief-in-stukken.md`, bijgesteld in 036): drie stukken: alle volle jaren samen en het lopende
jaar tot het definitieve deel (beide 180 dagen bewaard), en de laatste 3–4 maanden elke dag opnieuw (±7–9 Open-Meteo-aanroepen
per punt in plaats van ±285). Eén lange aanvraag is veel sneller dan elf losse jaren.

**Open:** e-mailmeldingen; bronnen via de Worker met gedeelde cache; chemische waterkwaliteit, KNMI-metingen op het dashboard, Sentinel-1 en Landsat. De oude tabel `api_snapshots` staat nog in Supabase.

De API-testpagina toont de bronnen zonder sleutel, inclusief BGT-bostype (`shared/bgt.ts`:
`bgtNaarBostype()`), en kan gebieden volgen. De Worker (`worker/app.ts`) heeft `/api/health` en
`/api/knmi/*` via `guarded()`; nog niet tegen echte KNMI-antwoorden getest. De Worker praat met de budgetbewaking via
de publishable key plus een eigen sleutel `WORKER_TOKEN` (geen service role; `020-worker-toegang.md`). Die sleutel zet de
gebruiker met `node scripts/worker-token.mjs`; de KNMI- en Copernicus-secrets staan er al.

## Commando's

- `npm run dev` – lokale frontend (Vite)
- `npm run build` – productiebuild naar `dist/`
- `npm test` – Vitest (geen echte aanroepen; nagebootste bronnen in `tests/fakeSources.ts`)
- `npm run lint`, `npm run typecheck`, `npm run check` (alles plus build)
- `npx wrangler dev --port 8787 --ip 127.0.0.1` – site + API + redirects lokaal (of lichter:
  `npx vite preview --port 8787`, zonder redirects)
- `node scripts/browsercheck.mjs` – alle pagina's: axe (WCAG AA), console, telefoon/desktop, licht/donker,
  oude adressen. In Git Bash met `PAGES=/…` eerst `MSYS_NO_PATHCONV=1` zetten, anders wordt `/` een pad.
- `node scripts/livecheck.mjs [map] [pad]` – één gebiedspagina met de echte bronnen (zuinig gebruiken)
- Worker-secrets lokaal in `.dev.vars` (staat in `.gitignore`)
