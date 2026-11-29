# 002 – API-verkenner online (tijdelijk)

> Sinds 003 heet de pagina de API-testpagina en staat hij op `/developers/api-test`; `/apitest` verwijst door.

## Context
Om te zien wat de bronnen zonder API-sleutel kunnen leveren is er een testpagina op `/apitest`. De Worker
met `guarded()` is nog niet aangesloten.

## Besluit
De pagina gaat mee in de productiebuild (tweede ingang in `vite.config.js`) en roept de API's
rechtstreeks vanuit de browser aan. Dit is op verzoek van de gebruiker een uitzondering op de regel
in `001-budgetbewaking.md`.

## Bronnen
| Bron | Gebruik | Limiet / rem in de pagina | Bewaard in de browser |
|---|---|---|---|
| Open-Meteo | weer, bodem, lucht, historie, kleurkaarten | 600/min, 10.000/dag; alleen niet-commercieel | kaartpunten 15 min (hoogte 30 dagen) |
| ISRIC SoilGrids | bodemeigenschappen, WMS | fair use 5/min (REST) | zolang de pagina open is |
| PDOK Natura 2000 | gebiedsgrenzen | geen gepubliceerd | idem |
| BRO (publiek.broservices.nl) | putkenmerken, meetreeksen | weigert snelle reeksen; opnieuw proberen | idem |
| BRO-peilbuizen (PDOK OGC) | putten als kaartpunten | 15/min | 24 uur |
| Luchtmeetnet | PM2.5, PM10, NO₂ per station | officieel 100 per 5 min; 10/min | 15 min |
| GBIF | waarnemingen rond een punt | geen harde limiet; 30/min | 24 uur |
| PDOK Locatieserver | zoekbalk | 15/min | 24 uur |
| AHN (PDOK WMS + WCS) | hoogtekaart en hoogte op klikpunt | 15/min (WCS) | 30 dagen (hoogte) |
| BRO Bodemkaart (PDOK WMS) | kaartlaag | tegels | browsercache |
| EFFIS / GWIS (WMS) | brandrisico FWI | tegels | browsercache |
| BGT (PDOK OGC) | bostype bij klik (±200 × 200 m) en boskaart vanaf zoom 12 | 30/min | klik 7 dagen, vakken 30 dagen |

Vaste lijsten in `src/apitest/data/` (maken met `node scripts/apitest-referentie.mjs natura|stations`):
namen en begrenzing van de Natura 2000-gebieden (de Locatieserver kent geen natuurgebieden) en de
Luchtmeetnet-stations met coördinaten (dat kost 1 aanvraag per station).

## Grondwaterkaart
De Peilbuizen-tab toont de grondwaterstand onder maaiveld als vlak: gewogen gemiddelde (1/afstand²) van
putten binnen een instelbaar bereik (standaard 1000 m), daarbuiten leeg. Vaste kleuren van blauw (nat) naar
bruin (droog). Een schatting, geen meting.
- Drie PDOK-lijsten (putten, peilbuizen, meetreeksen) geven vooraf welke putten een reeks hebben en wanneer
  voor het laatst gemeten is. Daarmee wordt op periode gefilterd (week t/m alles, standaard 2 jaar).
- Daarvan worden de 90 verst uit elkaar liggende gekozen; per put één CSV bij de BRO, 4 tegelijk, een dag
  bewaard.

## BGT-bostype
`shared/bgt.ts` zet `fysiek_voorkomen` om naar loofbos, naaldbos, gemengd, heide of overig; dit wordt later
de bron voor het bostype in de drempelregels. De klik-gegevens komen altijd uit de BGT.

De boskaart gebruikt vanaf zoom 16 de BGT (vakken van ±2,8 km, gefilterd op bos en heide, 30/min) en op
zoom 12–15 en voor een gevolgd gebied **TOP10NL** `terrein_vlak` (vakken van ±5,5 km, 60/min). Reden: de
BGT-server doet 14 tot 42 seconden over een nog niet eerder gevraagd vak, TOP10NL 1,6 tot 3 seconden voor een
vier keer zo groot vak. TOP10NL is 1:10.000 met een eigen opnamejaar per vlak (in de tooltip). Vakken worden
30 dagen bewaard; nog niet geladen vakken zijn grijs.

## Gevolgde gebieden
Een bezoeker kan een Natura 2000-gebied volgen of zelf een vlak tekenen; dat blijft in de eigen browser
(`localStorage`), er is geen account of database. "Alleen gegevens uit dit gebied" maskeert de kaarten en
beperkt punten, tabellen en cijfers tot binnen de grens (`geo.ts`, `areas.ts`).
- Zolang een gebied gevolgd wordt, blijven antwoorden in IndexedDB: weer en lucht 15 min, historie,
  grondwater en GBIF 24 uur, bodem en grenzen 7 tot 30 dagen. Knop "Wissen en verversen".
- GBIF zoekt op een vereenvoudigde rand (hooguit 150 punten, 8 delen) en daarna wordt op de echte grens
  gefilterd; hooguit 1.500 waarnemingen per soortgroep, met pauzes tegen 429.
- Kaartlagen (WMS) worden alleen visueel gemaskeerd; de browser haalt de tegels nog gewoon op.

## KNMI (wél via de Worker)
De KNMI-sleutels mogen niet in de browser, dus de KNMI-tab gebruikt `/api/knmi/*` met `guarded()`
(bronnen `knmi-edr` en `knmi-wms`, 8/min). Kaartlagen: één vaste uitsnede van Nederland per laag en dag,
als base64 in de cache. Nog niet tegen echte KNMI-antwoorden getest; de testvoorbeelden zijn zelf opgesteld.

## Niet opgenomen of anders (controle 28-11-2026)
- **ESA WorldCover (Terrascope):** verbinding wordt verbroken. Overgeslagen.
- **EEA Natura 2000:** `bio.discomap.eea.europa.eu` onbereikbaar. Overgeslagen. EMODnet is geprobeerd als
  vervanger, maar dekt alleen zee.
- Beide zijn getest vanaf één netwerk; later opnieuw proberen.
- **EFFIS `ecmwf007.fwi`:** wordt geweigerd. Vervangen door `mf010.fwi` (EFFIS) en `ecmwf.fwi` (GWIS).

## Gevolgen
- De pagina is openbaar. Ze gebruikt geen sleutels en geen database.
- Aanvragen komen vanaf het apparaat van de bezoeker, zonder budgetbewaking. De remmen en caches gelden
  per browser, niet voor alle bezoekers samen.
- `supabase/migrations/20261128000000_apitest_bronnen.sql` legt de quota vast voor de Worker; nog niet
  uitgevoerd (net als de budgetmigratie).
- Verwijderen zodra de echte app deze bronnen via de Worker toont (uiterlijk na fase 3):
  `developers/api-test.html`, `src/apitest/`, `scripts/apitest-referentie.mjs`, de ingang in `vite.config.js` en de
  dependency `leaflet`.
