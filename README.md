# Symbios

Platform dat per natuurgebied laat zien hoe het ervoor staat: biodiversiteit, water, bodem, klimaat en
beheer. Alle gegevens zijn echt en komen rechtstreeks van open bronnen. Er is geen mockdata.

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
| `node scripts/livecheck.mjs` | één gebiedspagina met de echte bronnen controleren (zuinig gebruiken) |
| `node scripts/browsercheck.mjs` | controle in Chrome tegen een draaiende `wrangler dev`: toegankelijkheid, console, mobiel, oude adressen |

Elke push naar `main` wordt door Cloudflare Workers Builds gebouwd en gedeployd.

## Structuur

| Map | Inhoud |
|---|---|
| `src/app/` | routes, layout, taal en weergave |
| `src/ui/` | ontwerptokens en herbruikbare onderdelen (zie `/developers/componenten`) |
| `src/features/` | de pagina's |
| `src/charts/` | eigen SVG-grafieken en export |
| `src/data/` | gegevensmodel, gebieden en de live bronnen (`live/`) |
| `src/i18n/` | Nederlands (brontaal) en Engels; het type dwingt volledigheid af |
| `src/apitest/`, `developers/api-test.html` | de API-testpagina, een aparte ingang |
| `worker/` | Hono-API onder `/api/*` met budgetbewaking |
| `shared/` | pure functies voor frontend en worker |
| `supabase/` | schema en migraties |
| `changelogs.md`, `changelogs.nl.md` | wat er per versie veranderde en wie erom vroeg (ook op `/documentatie/changelogs`) |

## Gegevens en score

Alle cijfers komen live van open bronnen; er worden geen waarden verzonnen. Zie
`docs/decisions/004-echte-data.md`.

| Onderdeel | Bron | Bereik | Opmerking |
|---|---|---|---|
| Soortwaarnemingen | GBIF | vanaf 2016 | aantallen volgen de waarnemers |
| Grondwaterstand | BRO-peilbuizen (Nederland) | vanaf 2016 | diepte onder maaiveld, per buis |
| Weer, neerslagtekort, bodemvocht en -temperatuur | Open-Meteo (ERA5) | vanaf 2016 | model, 9 km, middelpunt; niet-commercieel |
| Ammoniak, NO₂, PM2,5 | Copernicus CAMS via Open-Meteo | vanaf 2022 | model, 11 km |
| Gemeten NO₂, PM2,5, ammoniak | RIVM Luchtmeetnet (Nederland) | laatste 5 weken | dichtstbijzijnde achtergrondstation ≤ 25 km; in de score (dag t/m maand) |
| Gemeten NO₂, PM2,5 | OpenAQ (via de Worker, sleutel) | laatste 5 weken | buiten Nederland, referentiestation ≤ 25 km; in de score (dag t/m maand) |
| Actieve branden | NASA FIRMS VIIRS (via de Worker, sleutel) | laatste 10 dagen | in of tot 1 km om het gebied; in de score (dag en week) |
| Watertemperatuur, waterstand, troebelheid | Rijkswaterstaat (via de Worker) | laatste meting | dichtstbijzijnde meetpunt ≤ 10 km, grote wateren; niet in de score |
| pH, CEC, koolstof | ISRIC SoilGrids | momentopname | modelschatting, soms onbereikbaar |
| Grenzen, zoeken, achtergrondkaart | PDOK | | |
| Zoeken op natuurgebied (wereld), grootste gebieden per land | Protected Planet (WDPA) | maandelijkse uitgave | natuurgebieden eerst, daarna plaatsen van groot naar klein |
| Habitattypen (oppervlakte, kwaliteit) | BIJ12 habitattypenkaart | laatste kartering | Natura 2000 vooraf geteld (`scripts/habitattypen.mjs`), elders in NL per kader |
| Landbedekking | ESA WorldCover | 2021 | geteld binnen de grens |

De **toestandsscore** (`shared/score.ts`) is indicatief. Lucht wordt getoetst aan advieswaarden (ammoniak 3,
NO₂ 10, PM2,5 5 µg/m³ per jaar): schoon 100, op het advies 70, op 2× het advies 45, op 4× 0 (lineair
daartussen), dus boven het advies nooit "goed". Grondwater, bodemvocht en neerslagtekort worden vergeleken met
dezelfde plek in eerdere jaren (minstens drie): tot een halve standaardafwijking slechter telt als 100, bij drie
als 0, met een ondergrens voor de spreiding (grondwater 5 cm, bodemvocht 1 procentpunt, neerslagtekort 10 mm). Voor
een dag, week of maand gaan NO₂ en PM2,5 tegen een grens geschaald tussen de WHO-dag- en jaargrens (`referenceFor`),
ammoniak altijd tegen 3 µg/m³; het neerslagtekort telt dan alleen in het groeiseizoen. De trend vergelijkt alleen
maatstaven die er een jaar eerder ook waren. Per thema het gemiddelde; gewichten lucht 35%, water 35%, bodem 15%, klimaat 15%. Scoort één thema onder
45, dan is het totaal hoogstens 69. Alleen bronnen die dichtbij genoeg zijn tellen mee (peilbuis hoogstens 500 m
buiten het gebied, modelcel hoogstens één cel ervan af); grote gebieden krijgen tot vier modelpunten. De laatste
dagen van het weerarchief komen uit de verwachting van Open-Meteo (voorlopig).

## Wat je kunt

| Pagina | Inhoud |
|---|---|
| `/` | zoeken, en onder de grond de tools (`/tools/<tool>`: eerst een plek kiezen, dan naar de juiste plek op het dashboard; Excel-export op de toolpagina zelf) |
| `/hoe-werkt-het` | de stappen, de tools, waar de gegevens vandaan komen en voor wie |
| `/gebieden` | elke plek kiezen: zoeken, klikken, tekenen, of een Natura 2000-gebied of nationaal park |
| `/gebieden/:plek` | score (dag/week/maand/jaar), thema's, soorten, grafieken met periodefilter, kaart, analyse, beheer, rapport; bij klimaat, lucht en bodem een kaart van de omgeving (raster van 25 modelpunten nu of op een dag, of SoilGrids-lagen) |
| `/vergelijken` | tot drie plekken over een gekozen periode, of twee jaren van dezelfde plek (ook een deel van het jaar) |
| `/mijn` | account en groepen, volglijst, waarschuwingsgrenzen en eigen uploads |
| `/inloggen` | optioneel inloggen (e-maillink of Google), alleen nodig om met een groep te delen |
| `/groep/:code` | lid worden van een groep via een uitnodigingslink (7 dagen geldig) |
| `/instellingen` | taal, thema en kaartweergave (rechthoeken, punten, vervaging) |
| `/methodologie` | bronnen, score, voorspellingen en beperkingen |

Filters, periode, tabblad en analysekeuzes staan in de URL, dus een link toont hetzelfde. Op het dashboard stuurt
één tijdkeuze de toestand, de tegels en de grafieken; een grafiek kan een eigen periode krijgen ("Aangepast";
`src/ui/PeriodPicker.tsx`, in de URL als `tijd-…`, zie `docs/decisions/029-een-tijdkeuze.md`), ook in Analyse,
Vergelijken en het rapport. Grafieken zijn als
CSV, SVG of PNG te exporteren; het rapport druk je af of sla je op als PDF.

## Voorspellingen

Op maandwaarden van afgeronde maanden (`shared/monthly.ts`, `shared/forecast.ts`): trend en seizoen,
Holt-Winters (additief), voortschrijdend gemiddelde of een rechte lijn, met een band van 80% of 95% uit de
fouten in het verleden en een toets op de laatste maanden die bij het schatten zijn weggelaten. Te weinig of
te gatenrijke data levert geen voorspelling maar een uitleg. Afwijkingen: robuuste z-score per
kalendermaand. Verbanden: Pearson en Spearman, met vertraging en zonder seizoen.

## Accounts en groepen

Zonder account staat alles in de eigen browser. Wie inlogt (Supabase Auth: e-maillink of Google) kan
waarschuwingen, maatregelen en de volglijst delen met een groep: elk lid ziet en wijzigt ze, en wijzigingen
komen via Realtime direct bij iedereen. De database bepaalt wie wat mag (RLS); zie
`docs/decisions/005-groepen.md` en `supabase/migrations/20261130150000_groepen.sql`.

## Nog te doen

- Bronnen via de Worker met gedeelde cache en `guarded()` (de migraties staan er nu; wacht op de secrets).
- E-mailmeldingen bij overschreden grenzen.
- Chemische waterkwaliteit (waterschappen), KNMI-metingen, Sentinel-1 en Landsat, en branden.
- NDFF is niet vrij toegankelijk; alleen met een abonnement te koppelen.
- Vitest bijwerken (meldingen van `npm audit` betreffen alleen ontwikkelgereedschap).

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
| `/api/air` | `?lat=48.40&lon=2.70` (OpenAQ, `OPENAQ_KEY`) | stations 7 dagen, dagwaarden 1 uur |
| `/api/fires` | `?bbox=51.95,4.95,52.10,5.10` (FIRMS, `FIRMS_MAP_KEY`; raster 0,05°, ≤ 3°) | 30 min / 2 dagen |

KNMI werkt pas met de Worker-secrets `KNMI_EDR_KEY`, `KNMI_WMS_KEY`, `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY` en de migraties; zonder die geeft de API 503 (er wordt dan niets aangeroepen).

## Instellingen

- **Cloudflare:** build `npm run build`, deploy `npx wrangler deploy`. Geheimen alleen als Worker-secret
  (`npx wrangler secret put NAAM`), nooit in `VITE_`-variabelen of in de repo.
- **Supabase:** migraties staan in `supabase/migrations/`.
- De eerdere testsite (temperatuur Amsterdam) en de bijbehorende GitHub Action zijn verwijderd. De tabel
  `api_snapshots` en de gegevens daarin staan nog in Supabase (`supabase/schema.sql`).
