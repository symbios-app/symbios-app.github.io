# 031 – Overal even goed: meer wereldwijde bronnen

## Context

De gebruiker wil dat elke functie overal werkt en dat de score zo veel mogelijk gegevens gebruikt, zolang hij daar
nauwkeuriger van wordt. Op Verkennen moet de kaart bij de bezoeker beginnen, en de gekleurde beschermde gebieden
moeten er overal zijn, niet alleen in Nederland. Symbios is niet-commercieel.

## Besluit

**Kaart op Verkennen (fase 1).**
- **Beginpunt:**
  - Precies als de bezoeker de site al toestemming voor de locatie gaf (`navigator.permissions`).
  - Anders ongeveer via `GET /api/plek`. De Worker leest `request.cf` van Cloudflare, rondt af op 0,1° en zet
    `Cache-Control: private, no-store`. Er gaat geen externe aanroep uit en er wordt niets bewaard.
  - Zonder plek blijft Nederland in beeld.
  - De knop **Naar mijn locatie** vraagt de precieze plek (`Permissions-Policy: geolocation=(self)`).
- **Beschermde gebieden wereldwijd: WDPA** (UNEP-WCMC en IUCN, Protected Planet), rechtstreeks van hun ArcGIS-dienst.
  Die heeft CORS en geen sleutel.
  - Kaartlaag: de gecachte tegels tot zoom 12, daarboven één `export`-afbeelding per tegel.
  - Klikken: een puntquery op laag 1. In Nederland blijven PDOK-Natura 2000 en de nationale parken de bron; WDPA-treffers
    met de aanduiding Habitat- of Vogelrichtlijn of National Park in NLD vallen dan weg.
  - Gebied: de verwijzing `wdpa~<site_id>` (soort `protected`). De grens komt als GeoJSON, met de dienst al vereenvoudigd
    naar de grootte (`maxAllowableOffset` 0,0002°–0,005°) en daarna hooguit 4000 punten. Bewaard voor 30 dagen.
- **Voorwaarden van de WDPA:**
  - alleen niet-commercieel gebruik;
  - de gegevens niet downloadbaar (geen export van de grens);
  - de bron met maand en jaar van de uitgave (uit `copyrightText` van de dienst) en een link naar protectedplanet.net,
    in de kaart, op het dashboard en in het rapport.
- De EEA-diensten voor Natura 2000 in heel Europa gaven 503, en zijn niet gebruikt.

**Water wereldwijd, score met alle grondwatergegevens (fase 2).**
- **Peilbuizen** uit drie bronnen achter één `loadWells` (`src/data/live/wells.ts`), gekozen op de kaders in
  `shared/region.ts`. Overal dezelfde betekenis: diepte onder maaiveld in meter.
  - BRO in Nederland, zoals eerder.
  - Hub'Eau in Frankrijk, ook overzee: `niveaux_nappes/stations?bbox=` en `chroniques` (`profondeur_nappe`, een
    meting als "Incorrecte" valt weg).
  - USGS in de VS: `time-series-metadata` met parameter 72019 en daggemiddelde 00003, dan `daily`. Voet naar meter in
    `shared/units.ts`. Zonder sleutel geldt een lage uurgrens per adres; de rem staat op één aanvraag per seconde.
  - Het Verenigd Koninkrijk valt af: de EA geeft alleen standen ten opzichte van zeeniveau, zonder maaiveld.
- **Score over alle putten:** elke put in het gebied of hoogstens 500 m erbuiten telt (tot vijf). Elke put gaat tegen
  zijn eigen eerdere jaren en de maatstaf is het gemiddelde (`combine` in `shared/score.ts`). Zo telt een verschil in
  hoogte of grondlaag tussen buizen niet mee. De grafiek toont de gekozen put.
- **Wortelzone:** bodemvocht diep (ERA5, 28–100 cm) kwam al mee in de ERA5-aanvraag. Het telt nu overal als maatstaf in
  water en staat op het tabblad Water. Dat kost geen extra aanroep.
- **Rivierafvoer** (GloFAS v4 via de Open-Meteo Flood API, cellen van 0,05°), in `shared/river.ts`:
  - Eerst een proef: twee weken afvoer van het gebied plus één cel eromheen (hoogstens 5 × 5 cellen), een maand bewaard.
  - De cel met de grootste gemiddelde afvoer telt alleen vanaf 10 m³/s en hoogstens 5 km van het gebied. Kleine
    stroompjes zijn in GloFAS onbetrouwbaar.
  - Dan de reeks sinds 2016 in stukken, zoals het weer (023), en een week vooruit als verwachting.
  - De rivier laadt pas na het weer, en vorst en zon pas daarna: samen zouden ze de minuutgrens van Open-Meteo raken.
- Sentinel-2 blijft buiten de score: elk bezoek zou dan Copernicus-quotum kosten.

**Kaartlagen en terrein wereldwijd (fase 3).**
- Twee kaartlagen voor de hele wereld op de gebiedskaart (`src/features/map/overlays.ts`):
  - `protected`: de WDPA-laag van Verkennen. Een klik geeft de namen en de soort bescherming (de puntquery).
  - `treeLoss`: boomkroonverlies van Global Forest Watch (Hansen/UMD/Google/USGS/NASA, CC BY 4.0), versie 1.11
    (2001–2023). Die tegels zijn doorzichtig buiten het verlies. Nieuwere versies (1.12, 1.13) leiden om naar
    "dynamische" tegels die ook bos zonder verlies donker kleuren; die zijn zonder eigen kleurbewerking niet te lezen.
- **Hoogte, helling en ligging** (Open-Meteo Elevation API, Copernicus DEM GLO-90): één aanvraag met hoogstens 100
  punten, een jaar bewaard. Rekenwerk in `shared/terrain.ts`; tegels op Bodem, niet in de score.

## Gevolgen

- Een nieuwe bron in de browser: `wdpa` in `src/data/live/http.ts` (rem 300 ms, twee tegelijk) en
  `https://data-gis.unep-wcmc.org` in `connect-src`.
- Gebieden uit de WDPA zijn door landen aangeleverd en verschillen in nauwkeurigheid. Grote gebieden worden grof
  getekend.
- Nieuwe bronnen in de browser: `hubeau`, `usgs` en `glofas` in `src/data/live/http.ts`; `https://hubeau.eaufrance.fr`
  en `https://api.waterdata.usgs.gov` in `connect-src` (`flood-api.open-meteo.com` valt al onder `*.open-meteo.com`).
- Een nieuwe plek met een rivier kost de eerste keer ±300 extra Open-Meteo-eenheden (de reeks sinds 2016). Daarna
  alleen het laatste stuk, en het rivierarchief wordt per cel gedeeld.
- Water heeft nu vier maatstaven. Zonder peilbuis blijven er drie (overschot, wortelzone en, als er een rivier is,
  afvoer).
