# Data

Symbios only uses open sources and only shows real data. No values are invented or filled in; where a source has
nothing, there is an empty state with an explanation. The browser fetches the data directly from the sources (see
`docs/decisions/004-echte-data.md`) and stores the responses in the browser (IndexedDB), so the same question is not
asked again and again. Sources with a key (Copernicus Sentinel-2) go through our own Worker, which also stores the
responses and guards the costs.

## Sources

| Source | What Symbios takes from it | Where | Since | Resolution | Licence |
| --- | --- | --- | --- | --- | --- |
| Open-Meteo, ERA5(-Land) | Daily weather, soil temperature and soil moisture | World | 2016 | ±9 km | CC BY 4.0 |
| Open-Meteo, CAMS Europe | Ammonia, nitrogen dioxide, fine particles (PM2.5) | Europe | 2022 | ±11 km | CC BY 4.0 |
| Open-Meteo, CAMS global | Nitrogen dioxide, fine particles (PM2.5) | Outside Europe | mid-2022 | ±45 km | CC BY 4.0 |
| RIVM Luchtmeetnet | Measured nitrogen dioxide, fine particles (PM2.5) and ammonia at the nearest background station | Netherlands | last 5 weeks | station | Open data, with attribution |
| BRO groundwater monitoring | Groundwater levels per well | Netherlands | per well | point | Public domain |
| Hub'Eau (BRGM, ADES) | Groundwater levels per well, as depth below ground | France, including overseas | per well | point | Licence Ouverte 2.0 |
| USGS Water Data | Daily mean groundwater level per well (feet below ground, converted to metres) | United States | per well | point | Public domain |
| Open-Meteo, GloFAS v4 | River discharge per day and a week ahead | World | 2016 | 5 km | CC BY 4.0 |
| Rijkswaterstaat (through the Worker) | Latest measurement of water temperature, water level (relative to NAP) and turbidity at the nearest station | Netherlands, large waters | last week | station | No restrictions |
| GBIF | Species observations (including Waarneming.nl) | World | 2016 | point | CC0, CC BY or CC BY-NC per dataset |
| Copernicus Sentinel-2 L2A (through the Worker) | Greenness (NDVI) and canopy moisture (NDMI), averaged over the area | World | 2017 | 20 m, large areas coarser | Free use with attribution |
| Tichý et al. 2023 (Zenodo) | Ellenberg values per plant species | Europe | – | species | CC BY 4.0 |
| ISRIC SoilGrids | pH, CEC, organic carbon, nitrogen, texture, bulk density, gravel (six layers down to 2 m) | World | fixed | 250 m | CC BY 4.0 |
| PDOK | Boundaries of Natura 2000 and national parks, search, base map | Netherlands | – | – | CC0 / CC BY |
| BRO Soil map (PDOK) | Map layer soil type; click for the name | Netherlands | current version | 1:50,000 | CC0 |
| BIJ12 Habitat type maps (NDVH) | Nature types (area and quality per habitat type) and map layer habitat types; click for type, share and year | Natura 2000 in the Netherlands | latest survey | polygon | Public domain |
| BIJ12 Nature Network Netherlands | Map layer with the boundary; click for the regulation | Netherlands | current | polygon | Public domain |
| ESA WorldCover (Terrascope) | Land cover within the boundary (nature types) and map layer land cover (eleven classes) | World | 2021 | 10 m | CC BY 4.0 |
| Global Forest Watch (Hansen/UMD, v1.11) | Map layer tree cover loss | World | 2001–2023 | 30 m | CC BY 4.0 |
| Copernicus DEM GLO-90 (Open-Meteo) | Elevation, slope and aspect (Soil tab) | World | fixed | 90 m | Free use with attribution |
| OpenAQ (through the Worker) | Measured nitrogen dioxide and fine particles (PM2.5) at the nearest reference station | World, outside the Netherlands | last 5 weeks | station | Per network; credit OpenAQ and the network |
| NASA FIRMS, VIIRS NOAA-20/21 (through the Worker) | Active fires in or within 1 km of the area | World | last 10 days | 375 m | NASA, free with attribution |
| RVO Basisregistratie Gewaspercelen (PDOK) | Map layer farm parcels; click for crop and year | Netherlands | this year | parcel | Public domain |
| RIVM Grootschalige stikstofdepositie | Map layer total nitrogen deposition; click for the value (mol N/ha per year) | Netherlands | 2025 | 1 km | No restrictions |
| OpenStreetMap and Photon | Base map and search outside the Netherlands | World | – | – | ODbL |
| Protected Planet (WDPA, UNEP-WCMC and IUCN) | Protected areas: map layer, areas at a point, boundaries, search by name, the largest per country and in view | World | monthly release | area | Non-commercial, with attribution |

Every chart shows the source with the kind of data ("Source: measurements – BRO", "Source: observations – GBIF",
"Source: model – Open-Meteo") and up to which day the data runs. Internally every data point carries a confidence tier:

- **1:** a measurement at the place;
- **2:** a measurement nearby or a compiled source;
- **3:** a model value.

## Measures

| Measure | Unit | Source | How |
| --- | --- | --- | --- |
| Groundwater level | m below ground | BRO, Hub'Eau, USGS | BRO: ground level minus the level relative to NAP; Hub'Eau: as supplied; USGS: feet × 0.3048 |
| River discharge | m³/s | GloFAS | The cell with the largest discharge within 5 km, only from 10 m³/s |
| Precipitation surplus | mm | ERA5 | Precipitation minus evaporation (ET₀), per day |
| Soil moisture | % | ERA5 | Volume percentage of water in 0–7 cm |
| Deep soil moisture | % | ERA5 | Volume percentage of water in 28–100 cm (archive only) |
| Soil temperature | °C | ERA5 | 0–7 cm, daily mean |
| Air temperature | °C | ERA5 | 2 m, daily mean |
| Highest temperature | °C | ERA5 | 2 m, daily maximum |
| Lowest temperature | °C | ERA5 | 2 m, daily minimum (own request, only on Climate and weather) |
| Precipitation | mm | ERA5 | Daily total |
| Evaporation | mm | ERA5 | Reference evapotranspiration (FAO ET₀), daily total |
| Precipitation deficit | mm | Calculated | Evaporation minus precipitation, summed over the growing season |
| Humidity | % | ERA5 | 2 m, daily mean |
| Wind | km/h | ERA5 | 10 m, highest hourly value of the day |
| Sunshine | hours | ERA5 | Hours of sun per day, from the radiation (same) |
| Fire risk (FWI) | index | Calculated | Canadian Fire Weather Index from the weather |
| Ammonia | µg/m³ | CAMS | Daily mean of hourly values (at least 18 hours) |
| Nitrogen dioxide | µg/m³ | CAMS | Same |
| Fine particles (PM2.5) | µg/m³ | CAMS | Same |
| Observations | count | GBIF | Per month in the area |
| Species | count | GBIF | Per year in the area |
| Greenness (NDVI) | index (−1 to 1) | Sentinel-2 | (B8 − B4) / (B8 + B4), monthly mean over the cloud-free pixels |
| Canopy moisture (NDMI) | index (−1 to 1) | Sentinel-2 | (B8 − B11) / (B8 + B11), likewise |

GBIF: only wild observations. Living collections (zoo, botanical garden) and fossils are left out (`basisOfRecord`);
what is kept, cultivated, managed or released (`degreeOfEstablishment`) is counted separately and subtracted. Species
are fetched 1,000 at a time (`facetOffset`): GBIF returns no more per request.

How the precipitation deficit, the fire risk and the satellite values are calculated is explained in
[Calculations](calculations.md).

## Where the values come from

- **Model values** (ERA5, CAMS):
  - Taken at the centre of the area.
  - Large areas get up to four model points spread over the area, averaged per day.
  - Each series shows how far the model point is from the area.
- **Wells:**
  - First the wells in the area, otherwise those up to about 3 km around it.
  - For the score only a well in the area or at most 500 m outside it counts.
  - Wells with a recent measurement come first.
- **Species:** observations within the boundary of the area (a simplified shape).
- **Air quality stations** (Luchtmeetnet in the Netherlands, OpenAQ elsewhere):
  - Per substance the nearest background station up to 25 km outside the area: rural, otherwise urban. Traffic,
    industrial and mixed stations (ports, industrial estates) do not count. With OpenAQ only reference stations (no
    low-cost sensors) that reported something in the last two weeks.
  - Daily mean over the local day, only with at least 18 hourly values (OpenAQ: 75% of the hours).
  - A second line next to the model in the Air charts, per day or week, and a measure of its own in the score for a
    day, week or month (see Calculations).
- **Active fires** (NASA FIRMS): detections by VIIRS on NOAA-20 and NOAA-21 with nominal or high confidence, in or
  within 1 km of the area. Only on the area map, not in the score. Only for areas up to 3° per side.
- **Surface water** (Rijkswaterstaat):
  - Per quantity the nearest station up to 10 km outside the area, from a fixed list of stations that still measure
    (`public/data/rws-meetpunten.json`, made with `scripts/rws-meetpunten.mjs`).
  - Only the latest measurement, on the Water tab. If a station measures at several depths, the shallowest.
  - No series and not in the score: the stations are in the large rivers, lakes and the sea, not in pools and streams.

## How current

- **The weather archive (ERA5)** lags about five days.
  - The last days come from Open-Meteo's forecast and are called *provisional*.
  - The same request returns the forecast for the next 7 days. It is kept apart from the measurements and does not
    count for the score. You see it as a dotted line in the charts; it is also used under "What plays a part" and to
    forecast the current month.
  - Deep soil moisture only comes from the archive.
- **Air quality** runs up to yesterday. The same request returns the CAMS forecast for the next 4–5 days (ammonia 4,
  nitrogen dioxide and fine particles 5), kept apart in the same way.
- **Wells** are sometimes read by hand. Some series lag by months; they then do not count for the score, but they
  are still shown in the chart.
- **Satellite** (Sentinel-2): an image every 2–3 days, but no value under clouds. Per month; the current month is
  still filling up. Only loads on the Biodiversity and Analysis tabs.
- **Stations** (Luchtmeetnet, OpenAQ): updated every hour; the last days may still be corrected.
- **Active fires** (FIRMS): a few hours after an overpass, around 13:30 and 01:30 local time.
- **Surface water** (Rijkswaterstaat): measured every 10 minutes, not yet validated. Only a measurement of at most a
  week old is shown. Loads only on the Water tab.
- **Current** means in Symbios: at most a week old. Older values are shown in charts but do not count for tiles,
  score and warnings.

Times: daily values apply in the time zone of the place itself (Europe/Amsterdam in the Netherlands,
America/New_York in Manhattan).

## How long responses are kept

| Data | Kept |
| --- | --- |
| Weather and soil (ERA5): the last 3–4 months / earlier parts | 12 hours / 180 days |
| Frost and sun (ERA5), the same way | 12 hours / 180 days |
| Air quality | 1 day |
| Environment map now / a day in the past | 30 minutes / 30 days |
| Wells in an area / series of a well that still measures / that reported nothing for a week | 7 days / 1 day / 30 days (again as soon as the well list names a newer measurement) |
| Observations and species per year: current year / last year / earlier years | 6 hours / 7 days / 60 days |
| Species (list, map) / species names | 6 to 12 hours / 90 days |
| Soil map (SoilGrids) | 180 days |
| Satellite (Sentinel-2), current year / earlier years | 1 day / 90 days (180 days in the Worker) |
| Stations (Luchtmeetnet), current week / earlier weeks | 1 hour / 30 days |
| Stations (OpenAQ), stations / daily values | 7 days / 1 hour (the same in the Worker) |
| Active fires (FIRMS) | 30 minutes (in the Worker: current five days 30 minutes, the five before 2 days) |
| Surface water (Rijkswaterstaat) | 1 hour (also 1 hour in the Worker) |
| Area boundaries | 30 days |
| Search results | 7 days |
| Click on a map layer | 1 hour |

Per source, the browser keeps a gap between requests and only makes a few at a time. On a failure (5xx) it waits a
moment and tries again. On too many requests (429) the whole queue of that source waits (as long as the source asks),
and after that the source goes one at a time with at least 2 seconds in between for the rest of the visit. GBIF names
no fixed limit: when busy it refuses after about eight quick requests. That is why one request per year fetches both
the observations per month and the species. A response that breaks off halfway is requested once more. If a
source fails, the dashboard reports it separately and the rest keeps working.

Open-Meteo counts a request over a long time as several calls: every two weeks per model point counts as one. The
series since 2016 thus costs about 285 calls per point, and a large area with four points about 1,140. The free limit
is 600 per minute, 5,000 per hour and 10,000 per day. That is why Symbios asks for the archive in parts: ERA5 is final
after about three months, so everything before that is kept for half a year. That is two requests: all full years since
2016 together, and the current year up to the final part. One long request takes a few seconds, eleven separate years
half a minute together; the number of calls is the same. Only the last 3–4 months (7 to 9 calls per point) are asked
again every day.

What the score needs goes first in a source's queue: at GBIF first the records and species per year, then the single
records for the map and the seasons. A year with more than 1000 species only asks for the pages from 1000 on.

## The Netherlands and the rest of the world

| | Netherlands | Europe | Rest of the world |
| --- | --- | --- | --- |
| Weather, soil, fire risk | yes | yes | yes |
| Nitrogen dioxide, fine particles | yes (11 km) | yes (11 km) | yes (45 km, from mid-2022) |
| Ammonia | yes | yes | no |
| Groundwater | yes (BRO) | France (Hub'Eau) | United States (USGS) |
| River discharge (GloFAS) | yes | yes | yes |
| Air quality stations | yes (Luchtmeetnet) | yes (OpenAQ, where networks share) | yes (OpenAQ, where networks share) |
| Active fires (FIRMS) | yes | yes | yes |
| Surface water | yes (Rijkswaterstaat, large waters) | no | no |
| Species (GBIF) | yes | yes | yes |
| Greenness and canopy moisture (Sentinel-2) | yes | yes | yes |
| Soil map (SoilGrids) | yes | yes | yes |
| Natura 2000 boundaries and national parks | yes (PDOK) | yes (WDPA) | yes (WDPA) |
| Map layers soil map, habitat types, nature network, farm parcels, nitrogen deposition | yes | no | no |
| Map layer land cover (WorldCover) | yes | yes | yes |
| Map layers protected areas (WDPA) and tree cover loss | yes | yes | yes |
| Elevation, slope and aspect | yes | yes | yes |
| Address search | PDOK | Photon | Photon |
| Base map | PDOK | OpenStreetMap | OpenStreetMap |

Outside the Netherlands Symbios does not query the Dutch sources (BRO, PDOK boundaries), and outside France and the
United States not Hub'Eau and the USGS either, because they have nothing there.

## What is missing

- Chemical surface water quality (such as nitrate, phosphate and oxygen), breeding bird trends and managers per area:
  there is currently no suitable open connection for these.
- The NDFF (Dutch national species database) is not freely accessible.
- Vegetation height, dead wood, tree species as a map, water depth of pools and streams, phosphorus in the soil and
  recreation pressure: no open source or map service. Leaf type and tree cover density (Copernicus HRL) will follow
  when the EEA map service works again.
- Radar soil moisture (Sentinel-1), satellite series from before 2017 (Landsat), active fires (FIRMS) and KNMI
  measurements on the dashboard are still to come.
- Groundwater outside the Netherlands, France and the United States: no open source with depth below ground (the
  United Kingdom only gives levels without ground level).
- **Soil pH as a series:**
  - SoilGrids gives a single estimate without a course over time.
  - A pH series can only come from own measurements.
  - With own measurements Symbios can calculate earlier months (see
    [Calculations](calculations.md#calculating-earlier-months)).

## Attribution

Where licences require it, the source is shown in the interface: under every chart, on the map (PDOK,
OpenStreetMap) and on the Sources page. ERA5 and CAMS are Copernicus data; greenness and canopy moisture contain
modified Copernicus Sentinel data. With a map layer the source is shown on the map, for land cover with the credit
ESA WorldCover asks for. Open-Meteo is free for non-commercial
use. For protected areas from the WDPA the map, the dashboard and the report show the source, the month and year of
the release and a link to Protected Planet; the boundaries cannot be downloaded (a WDPA condition).
