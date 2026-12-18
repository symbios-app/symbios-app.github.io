# API and links

## Worker API

The Worker answers everything under `/api/*`. Responses are JSON. External sources behind the API go through the
budget guard and are cached.

| Route | What | Kept |
| --- | --- | --- |
| `GET /api/health` | Whether the Worker is running and what works (`features`: `knmi`, `satellite`, `water`, `air`, `fires`; never which keys exist) | no |
| `GET /api/knmi/stations` | KNMI weather stations | 30 days |
| `GET /api/knmi/nearest?lat=51.57&lon=5.27` | The nearest station | 10 minutes |
| `GET /api/knmi/daily?station=…&from=2026-10-01&to=2026-10-31` | Daily values of a station | 30 days |
| `GET /api/knmi/wms?layer=neerslag` | KNMI map layer (precipitation) | 1 day |
| `POST /api/satellite` with `{ "shape": [[[[lon, lat], …]]], "year": 2025 }` | Sentinel-2: NDVI and NDMI per ten days for a shape and a year | current year 1 day, earlier 180 days |
| `GET /api/water/hoekvanholland` | Rijkswaterstaat: latest measurement (water temperature, water level, turbidity) of a station from `public/data/rws-meetpunten.json`; any other station gives 404 | 1 hour |
| `GET /api/plek` | Roughly where the visitor is (Cloudflare, rounded to 0.1°; nothing stored); 204 if unknown | no |
| `GET /api/air?lat=48.40&lon=2.70` | OpenAQ: daily means of NO₂ and PM2.5 (µg/m³) over the last 5 weeks at the nearest reference station within 25 km | stations 7 days, daily values 1 hour |
| `GET /api/fires?bbox=51.95,4.95,52.10,5.10` | NASA FIRMS: fires of the last 10 days (VIIRS NOAA-20/21, nominal or high) in a box south,west,north,east on 0.05°, at most 3° per side | current 5 days 30 minutes, earlier 2 days |

The KNMI routes only work once the Worker secrets `KNMI_EDR_KEY` and `WORKER_TOKEN` are set (the Worker's own key for
the budget guard, see `docs/decisions/020-worker-toegang.md`). The satellite needs `COPERNICUS_CLIENT_ID`,
`COPERNICUS_CLIENT_SECRET` and `WORKER_TOKEN`; the shape has outer rings only and at most 1,000 points
(`docs/decisions/022-satelliet.md`). Surface water has no key and only needs `WORKER_TOKEN`. Stations need `OPENAQ_KEY`, active fires `FIRMS_MAP_KEY`
(plus `WORKER_TOKEN`); without a key they return 503 without calling anything.

For all routes (`docs/decisions/026-zero-trust.md`):

- Another site cannot use the API through a visitor's browser (`Sec-Fetch-Site: cross-site` → 403; no CORS
  headers).
- At most 120 requests per minute per address, 20 for the satellite (above that 429 with `Retry-After`).
- `POST /api/satellite` requires `Content-Type: application/json` (otherwise 415) and at most 64 kB (otherwise 413).

## Site addresses

Every choice is stored in the address. You can share any view, or build a link yourself. The site's paths and
parameters are in Dutch. Parameters with their default value can be left out.

### Pages

| Address | Page |
| --- | --- |
| `/` | Home |
| `/hoe-werkt-het` | How it works |
| `/tools/<tool>` | A tool: `kaartlagen`, `rapport`, `voorspellen`, `verbanden`, `excel`, `eigen-gegevens`, `volgen` (`vergelijken` goes to `/vergelijken`) |
| `/gebieden` | Explore: search, map, draw |
| `/gebieden/<ref>` | Dashboard of a place |
| `/gebieden/<ref>/rapport` | Report to print |
| `/vergelijken` | Compare |
| `/mijn` | My Symbios |
| `/instellingen` | Settings |
| `/inloggen`, `/auth/terug` | Sign in and return after signing in |
| `/groep/<code>` | Invitation to a group |
| `/bronnen` | Sources (the old address `/methodologie` redirects here) |
| `/documentatie`, `/documentatie/<page>` | This documentation |
| `/documentatie/changelogs` | Changelogs: what changed in each version |
| `/developers`, `/developers/componenten`, `/developers/changelogs`, `/developers/api-test` | For developers (admins, or turned on in the account) |

### A place (`<ref>`)

| Kind | Form | Example |
| --- | --- | --- |
| Natura 2000 | `n2000~<name>` | `n2000~Veluwe` |
| National park | `park~<name>` | `park~De Biesbosch` |
| Point with radius | `punt~<latitude>,<longitude>,<radius in m>` | `punt~40.75800,-73.98550,5000` |
| Drawn shape | `vorm~<latitude>,<longitude>_<latitude>,<longitude>_…` | `vorm~52.1,5.8_52.1,5.9_52.2,5.85` |

- The radius is 50 m to 25 km; the shape has 3 to 100 corners.
- For points and shapes `?naam=…` can be added for the name.
- Write the ref in an address with percent-encoding, so a space becomes `%20`.

### Dashboard

| Parameter | Values | Default |
| --- | --- | --- |
| `tab` | `biodiversiteit`, `soorten`, `water`, `bodem`, `klimaat`, `lucht`, `analyse`, `beheer` | overview |
| `periode` | `day`, `week`, `month`, `year`, `5year`, `all`, `custom`; drives condition, tiles, map and charts | `week` |
| `van`, `tot` | `YYYY-MM-DD`, with `periode=custom` | – |
| `per` | `day`, `week`, `month`, `year` | automatic |
| `maatregelen`, `advies` | `uit` (off) | on |
| `put` | BRO id of a well | the best well |
| `kaart` | layer of the environment map, for example `temperature`, `ph` | the first layer |
| `moment` | `YYYY-MM-DD` | now |
| `kaartlaag` | layer on the area map: `soilmap`, `habitat`, `natureNetwork`, `landcover`, `farmland`, `nitrogen` | none |
| `grafiek` | the measure whose chart a theme tab shows | the first |
| `jaren` | `aan` (on): the chart puts the same period in earlier years side by side | off |
| `tijd-<measure>` | own period of one chart ("Adjusted"): `week`, `month`, `year`, `5year`, `all` or `YYYY-MM-DD~YYYY-MM-DD` | follows `periode` |

Old links keep working: `score=` becomes the period; `vgl`, `venster` and `einde` are dropped.

### Analysis tab

| Parameter | Values | Default |
| --- | --- | --- |
| `v` | measure, or `eigen-<id>` for an own series | `temperature` |
| `methode` | `auto`, `seasonalAnomaly`, `seasonalTrend`, `holtWinters`, `movingAverage`, `linear` | `auto` |
| `horizon` | `3`, `6`, `12`, `24` (months) | `12` |
| `basis` | `3`, `5` (years) or `0` (all) | `0` |
| `x`, `y` | the two measures for relationships | precipitation, groundwater |
| `vertraging` | `0`, `1`, `2`, `3`, `6` (months) | `0` |
| `seizoen` | `uit` (season removed), `in` | `uit` |
| `tijd-voorspelling`, `tijd-verband` | period of that chart | all |

### Compare

| Parameter | Values | Default |
| --- | --- | --- |
| `modus` | `jaren` for two years | places |
| `plek` | a ref, optionally with `!<name>`; at most three times | – |
| `v` | measure | `temperature` |
| `periode` | as for the dashboard | `all` |
| `jaar`, `met` | the two years | last year, the year before |
| `maanden` | `4-9` for April to September | the whole year |

Example: `/vergelijken?v=soilMoisture&plek=n2000~Veluwe&plek=park~De%20Biesbosch` puts the soil moisture of the
Veluwe and the Biesbosch side by side, with an explanation.

### Measures (`v`, `x`, `y`, `grafiek`)

`groundwater`, `waterBalance`, `soilMoisture`, `deepSoilMoisture`, `soilTemperature`, `temperature`,
`maxTemperature`, `precipitation`, `evaporation`, `droughtDeficit`, `humidity`, `wind`, `fireRisk`, `ammonia`,
`nitrogenDioxide`, `pm25`, `observations`, `ndvi`, `ndmi`.
