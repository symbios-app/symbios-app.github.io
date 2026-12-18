# API en links

## Worker-API

De Worker beantwoordt alles onder `/api/*`. Antwoorden zijn JSON. Externe bronnen achter de API lopen via de
budgetbewaking en worden gecachet.

| Route | Wat | Bewaard |
| --- | --- | --- |
| `GET /api/health` | Of de Worker draait en wat werkt (`features`: `knmi`, `satellite`, `water`, `air`, `fires`; nooit welke sleutels er zijn) | niet |
| `GET /api/knmi/stations` | KNMI-weerstations | 30 dagen |
| `GET /api/knmi/nearest?lat=51.57&lon=5.27` | Het dichtstbijzijnde station | 10 minuten |
| `GET /api/knmi/daily?station=…&from=2026-10-01&to=2026-10-31` | Dagwaarden van een station | 30 dagen |
| `GET /api/knmi/wms?layer=neerslag` | KNMI-kaartlaag (neerslag) | 1 dag |
| `POST /api/satellite` met `{ "shape": [[[[lengte, breedte], …]]], "year": 2025 }` | Sentinel-2: NDVI en NDMI per tien dagen voor een vorm en een jaar | lopend jaar 1 dag, eerder 180 dagen |
| `GET /api/water/hoekvanholland` | Rijkswaterstaat: laatste meting (watertemperatuur, waterstand, troebelheid) van een meetpunt uit `public/data/rws-meetpunten.json`; een ander meetpunt geeft 404 | 1 uur |
| `GET /api/plek` | Ongeveer waar de bezoeker is (Cloudflare, afgerond op 0,1°; niets bewaard); 204 als dat niet bekend is | niet |
| `GET /api/air?lat=48.40&lon=2.70` | OpenAQ: daggemiddelden NO₂ en PM2,5 (µg/m³) van de laatste 5 weken bij het dichtstbijzijnde referentiestation tot 25 km | stations 7 dagen, dagwaarden 1 uur |
| `GET /api/fires?bbox=51.95,4.95,52.10,5.10` | NASA FIRMS: branden van de laatste 10 dagen (VIIRS NOAA-20/21, nominaal of hoog) in een kader zuid,west,noord,oost op 0,05°, hoogstens 3° per zijde | lopende 5 dagen 30 minuten, eerdere 2 dagen |

De KNMI-routes werken pas als de Worker-secrets `KNMI_EDR_KEY` en `WORKER_TOKEN` zijn ingesteld (de eigen sleutel
van de Worker voor de budgetbewaking, zie `docs/decisions/020-worker-toegang.md`). De satelliet vraagt
`COPERNICUS_CLIENT_ID`, `COPERNICUS_CLIENT_SECRET` en `WORKER_TOKEN`; de vorm heeft alleen buitenranden en hooguit
1.000 punten (`docs/decisions/022-satelliet.md`). Oppervlaktewater heeft geen sleutel en vraagt alleen `WORKER_TOKEN`. Meetstations vragen `OPENAQ_KEY`, brandhaarden
`FIRMS_MAP_KEY` (plus `WORKER_TOKEN`); zonder sleutel geven ze 503 zonder iets aan te roepen.

Voor alle routes geldt (`docs/decisions/026-zero-trust.md`):

- Een andere site kan de API niet via de browser van een bezoeker gebruiken (`Sec-Fetch-Site: cross-site` → 403; geen
  CORS-headers).
- Per adres hooguit 120 aanvragen per minuut, voor de satelliet 20 (daarboven 429 met `Retry-After`).
- `POST /api/satellite` wil `Content-Type: application/json` (anders 415) en hooguit 64 kB (anders 413).

## Adressen van de site

Alle keuzes staan in het adres. Je kunt dus elke weergave delen, of een link zelf opbouwen. Parameters met hun
standaardwaarde mogen weg.

### Pagina's

| Adres | Pagina |
| --- | --- |
| `/` | Start |
| `/hoe-werkt-het` | Hoe werkt het |
| `/tools/<tool>` | Een tool: `kaartlagen`, `rapport`, `voorspellen`, `verbanden`, `excel`, `eigen-gegevens`, `volgen` (`vergelijken` gaat naar `/vergelijken`) |
| `/gebieden` | Verkennen: zoeken, kaart, tekenen |
| `/gebieden/<ref>` | Dashboard van een plek |
| `/gebieden/<ref>/rapport` | Rapport om af te drukken |
| `/vergelijken` | Vergelijken |
| `/mijn` | Mijn Symbios |
| `/instellingen` | Instellingen |
| `/inloggen`, `/auth/terug` | Inloggen en terugkomen na inloggen |
| `/groep/<code>` | Uitnodiging voor een groep |
| `/bronnen` | Bronnen (het oude adres `/methodologie` verwijst hierheen) |
| `/documentatie`, `/documentatie/<pagina>` | Deze documentatie |
| `/documentatie/changelogs` | Changelogs: wat er per versie is veranderd |
| `/developers`, `/developers/componenten`, `/developers/changelogs`, `/developers/api-test` | Voor ontwikkelaars (beheerders, of aangezet in het account) |

### Een plek (`<ref>`)

| Soort | Vorm | Voorbeeld |
| --- | --- | --- |
| Natura 2000 | `n2000~<naam>` | `n2000~Veluwe` |
| Nationaal park | `park~<naam>` | `park~De Biesbosch` |
| Punt met straal | `punt~<breedte>,<lengte>,<straal in m>` | `punt~40.75800,-73.98550,5000` |
| Getekend vlak | `vorm~<breedte>,<lengte>_<breedte>,<lengte>_…` | `vorm~52.1,5.8_52.1,5.9_52.2,5.85` |

- De straal is 50 m tot 25 km; het vlak heeft 3 tot 100 hoeken.
- Bij punten en vlakken mag `?naam=…` erachter voor de naam.
- Schrijf de ref in een adres met procentcodering, dus een spatie wordt `%20`.

### Dashboard

| Parameter | Waarden | Standaard |
| --- | --- | --- |
| `tab` | `biodiversiteit`, `soorten`, `water`, `bodem`, `klimaat`, `lucht`, `analyse`, `beheer` | overzicht |
| `periode` | `day`, `week`, `month`, `year`, `5year`, `all`, `custom`; stuurt toestand, tegels, kaart en grafieken | `week` |
| `van`, `tot` | `JJJJ-MM-DD`, bij `periode=custom` | – |
| `per` | `day`, `week`, `month`, `year` | automatisch |
| `maatregelen`, `advies` | `uit` | aan |
| `put` | BRO-id van een peilbuis | de beste buis |
| `kaart` | laag van de omgevingskaart, bijvoorbeeld `temperature`, `ph` | de eerste laag |
| `moment` | `JJJJ-MM-DD` | nu |
| `kaartlaag` | laag op de gebiedskaart: `soilmap`, `habitat`, `natureNetwork`, `landcover`, `farmland`, `nitrogen` | geen |
| `grafiek` | de meetwaarde waarvan een themablad de grafiek toont | de eerste |
| `jaren` | `aan`: de grafiek zet dezelfde periode in eerdere jaren naast elkaar | uit |
| `tijd-<meetwaarde>` | eigen periode van één grafiek ("Aangepast"): `week`, `month`, `year`, `5year`, `all` of `JJJJ-MM-DD~JJJJ-MM-DD` | volgt `periode` |

Oude links blijven werken: `score=` wordt de periode; `vgl`, `venster` en `einde` vallen weg.

### Analyse-tab

| Parameter | Waarden | Standaard |
| --- | --- | --- |
| `v` | meetwaarde, of `eigen-<id>` voor een eigen reeks | `temperature` |
| `methode` | `auto`, `seasonalAnomaly`, `seasonalTrend`, `holtWinters`, `movingAverage`, `linear` | `auto` |
| `horizon` | `3`, `6`, `12`, `24` (maanden) | `12` |
| `basis` | `3`, `5` (jaar) of `0` (alles) | `0` |
| `x`, `y` | de twee meetwaarden bij verbanden | neerslag, grondwater |
| `vertraging` | `0`, `1`, `2`, `3`, `6` (maanden) | `0` |
| `seizoen` | `uit` (seizoen eruit), `in` | `uit` |
| `tijd-voorspelling`, `tijd-verband` | periode van die grafiek | alles |

### Vergelijken

| Parameter | Waarden | Standaard |
| --- | --- | --- |
| `modus` | `jaren` voor twee jaren | plekken |
| `plek` | een ref, eventueel met `!<naam>`; hoogstens drie keer | – |
| `v` | meetwaarde | `temperature` |
| `periode` | zoals bij het dashboard | `all` |
| `jaar`, `met` | de twee jaren | vorig jaar, het jaar daarvoor |
| `maanden` | `4-9` voor april–september | het hele jaar |

Voorbeeld: `/vergelijken?v=soilMoisture&plek=n2000~Veluwe&plek=park~De%20Biesbosch` zet het bodemvocht van de
Veluwe en de Biesbosch naast elkaar, met uitleg.

### Meetwaarden (`v`, `x`, `y`, `grafiek`)

`groundwater`, `waterBalance`, `soilMoisture`, `deepSoilMoisture`, `soilTemperature`, `temperature`,
`maxTemperature`, `precipitation`, `evaporation`, `droughtDeficit`, `humidity`, `wind`, `fireRisk`, `ammonia`,
`nitrogenDioxide`, `pm25`, `observations`, `ndvi`, `ndmi`.
