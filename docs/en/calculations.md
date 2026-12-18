# Calculations

All calculations live in `shared/` as pure functions with tests (Vitest). The same input always gives the same
result; there is no AI in the numbers. This document explains per part what happens and why.

## Daily, weekly, monthly and yearly values

- Daily values come straight from the source (ERA5) or from hourly values (CAMS). A day from hourly values only
  counts with at least 18 hours.
- Weekly, monthly and yearly values (`shared/aggregate.ts`, `shared/monthly.ts`) are the mean or the sum:
  - a **sum** for precipitation, evaporation, precipitation surplus and observations;
  - a **mean** for the rest.
- A month only counts once it is complete and has at least 20 days with a value.
- Units:
  - soil moisture arrives as m³/m³ and becomes volume percent (×100);
  - groundwater becomes depth below ground: for the BRO the ground level minus the level relative to NAP, for the USGS
    feet × 0.3048 (`shared/units.ts`); Hub'Eau already supplies the depth.

## Condition score

`shared/score.ts`. It is a summary, not an ecologist's judgement.

- **Display** (Settings): the **real value** by default. Each theme shows the measured value of the measure that scores
  worst, with what it is compared with (the limit or what is usual); at the top an assessment (good, attention, poor)
  and how many measures are good. If you prefer, choose a **score from 0 to 100**. In both cases the assessment follows
  from the same score: 70 or more is good, below 45 poor.

### Air and fire risk: against a guideline

- **Guidelines:**
  - ammonia: critical level (UNECE), for every window. 1 µg/m³ where lichens and mosses are an important part of the
    plants, otherwise 3 µg/m³ (higher plants). "Important part": at least 20 species of lichen and moss, and at least
    20% of the wild lichen, moss and vascular plant species seen in the area in the last 10 years (GBIF,
    `shared/ammonia.ts`). Calibrated on 13 places: heath and dunes 26–39%; city, zoo, botanical garden, petting farm
    and farmland 6–19%. Without data 3 applies;
  - nitrogen dioxide 10 µg/m³ and PM2.5 5 µg/m³ per year: WHO 2021, human health. Under Settings → Score you can also
    choose EU from 2030 (Directive 2024/2881: 20 and 10, per day 50 and 25) or EU now (Directive 2008/50/EC: 40 and
    25, no daily limit; the annual limit then applies to every window) (`AIR_LIMITS`);
  - fire risk (FWI, under climate and weather) 11.2: the EFFIS boundary between low and moderate, for every window.
    Twice that limit (22.4) almost coincides with the boundary of high (21.3), four times (44.8) with very high.
- **Score:** clean air 100, exactly at the guideline 70, twice the guideline 45, four times the guideline 0, gradual
  in between.
- **Shorter windows** (day, week, month) use a limit that suits the length of the average for nitrogen dioxide and
  fine particles.
  - The limit runs from the WHO daily limit (25 and 15 µg/m³) to the annual limit, scaled as a power law:
    `limit(T) = year × (day / year)^(ln(365/T) / ln(365))`.
  - A week comes to 18.5 and 10.4 µg/m³, a month to 14.7 and 8 µg/m³.
- **Station next to the model:** measured nitrogen dioxide, fine particles and ammonia at the nearest station within
  25 km (Luchtmeetnet in the Netherlands, OpenAQ elsewhere) are measures of their own, against the same limits. Only
  for a day, week or month (the station gives five weeks). No station: the measure drops out without a message. In
  "What plays a part" one line per substance; the model with its expectation comes first.

### Water, soil and climate: against earlier years at the same place

- **Groundwater, soil moisture, river discharge, precipitation deficit and precipitation surplus:** the window is compared with the same
  window in earlier years. At least three earlier years are needed.
- **Water** consists of four measures; lower is worse for all:
  - **groundwater** from all wells inside the area or at most 500 m outside it (up to five, BRO, Hub'Eau or USGS). Each
    well is compared with its own earlier years; the measure is the mean. So it does not matter that wells stand at a
    different height or in a different layer;
  - the **precipitation surplus** (mean per day), which recharges the groundwater;
  - **deep soil moisture** (28–100 cm, ERA5): the water in the root zone;
  - the **river discharge** (GloFAS), only for a river of at least 10 m³/s within 5 km (`shared/river.ts`).
  The surplus and the root zone exist everywhere, so water has a score everywhere, also without a well nearby.
- **Climate and weather** consists of the precipitation deficit (growing season) and the fire risk (all year).
- **Score:** up to half a standard deviation worse counts as 100; at three standard deviations the score is 0.
- **Spread:** that of a sample, never smaller than a meaningful minimum (groundwater 5 cm, soil moisture 1
  percentage point, precipitation deficit 10 mm, precipitation surplus 0.3 mm per day, river discharge 1 m³/s).
- **Season:** the precipitation deficit only counts for a day, week or month in the growing season: April to
  September, in the southern hemisphere October to March.

### Together

- **Per theme** the mean of its parts: within a theme every measure counts equally.
- **Weights:** air 35%, water 35%, soil 15%, climate 15%. Adjustable under Settings → Score (0–100, only the ratio
  counts; 0 = not counted, not for the cap either). The condition then says "Own score settings", the report which.
  - If a theme is missing, the others together count for 100%, and the missing part is shown.
  - "How the score is built up" shows for each measure how much it weighs (`sharesOf`): the theme weight divided by the
    number of measures in that theme. Rounded to 0.1%, together exactly 100% (`percents`).
  - Without a well nearby, for example, groundwater is missing; water then counts with the weather and the river.
- **Cap:** if one theme scores below 45, the total is at most 69 ("fair").
- **Biodiversity does not count:** the number of observations mainly depends on observers.
- **Trend:** compares like with like, so only measures that have a judgement now and a year earlier.
- **Freshness** (`shared/fresh.ts`): only measurements at most a week old count. For the daily score the last day
  counts. Groundwater changes slowly and well readings often arrive weeks later: there a reading up to three months
  old counts, with its date.
- **Distance:** only sources close enough count.
  - A well may be at most 500 m outside the area.
  - A model cell must cover the area or lie at most one cell away.

## Precipitation deficit and surplus

- **Precipitation surplus** per day: precipitation minus evaporation (ET₀). This can be negative.
- **Precipitation deficit** (`droughtDeficit`):
  - Evaporation minus precipitation, summed from the start of the growing season, and never below zero.
  - Outside the growing season it is 0.
  - The growing season follows the hemisphere: northern 1 April – 30 September, southern 1 October – 31 March.

## Frost and dry spells

- **Frost day:** the lowest temperature of the day (2 m) is below 0 °C. The tile counts the frost days in the chosen
  period, over the days with a value.
- **Dry day:** less than 1 mm of precipitation. The longest dry spell is the largest number of dry days in a row; a
  missing day breaks the run.
- **Usual:** the same calendar period in earlier years (since 2016), the median. Only years with at least 90% of the
  days count, and there must be at least three. For a period longer than a year it is not shown.
- **Sunshine:** hours per day from ERA5 (Open-Meteo derives it from the radiation); not a measurement.
- Calculations in `shared/climate.ts`.

## Fire risk (FWI)

`shared/fwi.ts`: the Canadian Fire Weather Index (Van Wagner 1987), as used by EFFIS.

- **A running system:** three moisture codes from yesterday determine today's.
  - FFMC: litter, responds within a day.
  - DMC: duff, responds in weeks.
  - DC: deep layer, responds in months.
- **Derived values:** from these follow the rate of spread (ISI), the fuel (BUI) and the index (FWI).
- **Input:** the day's highest temperature, lowest humidity and strongest wind stand in for noon; precipitation is
  the daily total.
  - The index is therefore somewhat higher than the official value at 12:00.
  - The course and the classes are still usable.
- **Day length per latitude** (as in the R package cffdrs):
  - the standard table above 30° north;
  - separate tables for 10–30° north, 10–30° south and south of 30° south;
  - a fixed value around the equator.
- **Start:** the standard values (FFMC 85, DMC 6, DC 15). A day without complete data is skipped.
- **Classes** (EFFIS): very low < 5.2, low < 11.2, moderate < 21.3, high < 38, very high < 50, extreme above that.

## Forecasting

`shared/forecast.ts`, with the background in `docs/decisions/008-voorspellen.md` and `014-lopende-maand.md`. Forecasts
work on complete months; of the current month, the days already measured count.

### Methods

- **Season and persistence:**
  - the mean of the calendar month, plus the deviation of the last month, fading out gradually;
  - the series itself determines how long (AR(1) on standardised deviations);
  - for groundwater that takes months, for precipitation hardly any time.
- **Trend and season:** the same, with a straight trend.
- **Holt-Winters:** level, damped trend and season that move along. The settings are chosen from 162 combinations.
- **Moving average** and **straight line:** without a season, for short series.
- **Automatic** (default):
  - starts from season and persistence;
  - another method only counts per month ahead where it was clearly (at least 25%) better in the test.

### The current month

- **What:** the first forecast month has usually begun. The days already measured (up to yesterday) count
  (`partialMonths` in `shared/monthly.ts`, `nowcast` in `shared/forecast.ts`).
- **Comparing:** those days are compared with the same first days of that calendar month in earlier years, and the
  previous month with its calendar month, both in standard deviations.
- **How much:** follows from the series itself, by least squares on the earlier months (at least 12). For groundwater
  and the precipitation deficit half a month says almost everything, for precipitation less.
- **After that:** every method continues from that estimate. Its uncertainty carries on as long as the series has a
  memory.
- **Sum:** for a sum (precipitation, evaporation, surplus) the current month only counts when all days so far are
  there.
- **Test:** at every earlier moment as many days of that month count as now, so the test and the band are right.
- **Weather forecast:** the forecast days of that month (weather up to 7, air up to 5 days) also count for the
  estimate (`partialAhead`). A forecast is not a measurement: the band gets the mean width of the band with and
  without those days. The test runs without them, because no forecasts were kept for earlier moments. See
  `docs/decisions/016-weersverwachting-in-voorspelling.md`.

### The test

- **Set-up:** each method forecasts from up to 48 earlier moments, using only the data of that time, and is compared
  with what was measured afterwards.
- **Result:**
  - the mean error per month ahead ("expected error");
  - how much better or worse that is than the calendar-month mean.
- **On 16 real series:** the error was 18% smaller than with the earlier default, and 42 to 57% smaller for
  groundwater.
- **Counting the current month** made the error in the first month 33% smaller on average, on 73 real series (KNMI
  and BRO, see `014-lopende-maand.md`).

### The band

- **Width:** always 95%. It follows from the same test: wide enough that 95% of the measurements fell inside it. The
  legend says so in plain words: with 95% probability the real value falls inside the band.
- **Few test pairs** (fewer than 30): the theoretical band applies.
- **Minimum length:**
  - automatic, season and persistence, trend and season: 24 months;
  - Holt-Winters: 36 months;
  - moving average and straight line: 12 months.

## Calculating earlier months

`shared/reconstruct.ts`, with the background in `docs/decisions/009-meer-reeksen-en-terugrekenen.md`. This is for a
series that is too short to forecast (fewer than 24 months), such as own pH measurements.

1. **At least 12 months with measurements** are needed.
2. **Search for the strongest relationship** with the other weather, soil and air measures (not with observations or
   own measurements).
   - Ordinary least squares, with at most two explanatory series, each from the same month or the month before.
   - Chosen step by step on the leave-one-out error.
   - An extra series must make that error at least 5% smaller.
3. **The fair test:** each month is left out, the whole choosing and fitting is redone, and that month is predicted.
   This gives the explained variance (R²), the mean error and the spread.
4. **Back-calculation** only happens with an R² of at least 0.5 in that test.
   - The earlier months are calculated, from the moment all explanatory series exist.
   - Measured months stay as they are.
5. **Forecasting with the filled series:**
   - The test of the forecast only counts real measurements.
   - If the band cannot be calibrated on measurements, the error of the relationship is added.

Without a strong relationship Symbios calculates nothing. That would be invented. A relationship is also not a
cause, and only holds for the conditions in the measuring period.

## Anomalies

`shared/analysis.ts`. A month is an anomaly when its robust z-score against the same calendar month is at least 2.

- **In the table:** the deviation in the unit of the measure (difference from the median of that calendar month) and
  how unusual the month is (`unusualness`): from 3 extreme, from 2 very unusual. "Unusual" (below 2) exists, but does
  not reach the threshold.

- **The yardstick:** the median and the median absolute deviation. That way the outliers do not stretch the
  yardstick themselves.
- **Length:** at least 24 months are needed.

## Relationships

- Pearson (linear) and Spearman (rank) between two monthly series.
- Optionally with a delay: the second series 1 to 6 months later.
- Optionally without the season: each month minus the mean of that calendar month, so the shared season does not
  produce a false relationship.

## Soil texture and C/N ratio

- SoilGrids gives clay, silt and sand in mass percent for each layer; these are first scaled to 100 % together.
- The texture class follows the USDA texture triangle: twelve classes, from sand to clay (`shared/soil.ts`).
- The C/N ratio is organic carbon divided by nitrogen (both in g/kg). Above 25 litter usually breaks down slowly; a low ratio
  points to a nitrogen-rich soil.
- Both are model estimates, not measurements.

## Terrain

- Elevation from the Copernicus 90 m elevation model, on a grid of at most 10 × 10 points across the area, never closer
  than 90 m (`shared/terrain.ts`). Elevation, lowest and highest point come from the points inside the area.
- **Slope:** for each point with four neighbours from the differences in height to the east and north (central
  differences), averaged. Only if the points are at most 300 m apart; otherwise a slope says little.
- **Aspect:** the direction the slopes face downhill (north, east, south or west). If more than half is flatter than
  2°, "flat"; if no direction has 40 % of the sloping points, "all directions".
- The terrain does not change and does not count in the score.

## What plays a part

For every measure of the score that is not good, or that gets worse, the overview says in one sentence whether it will
probably improve in the next period, and why (`shared/lagged.ts`, `shared/relations.ts`, `shared/prospect.ts`).
For example: *Will probably improve in the coming week, because more wind is expected*, or *Will probably not improve in
the coming week*.

- **As far ahead as the score:** after a daily score the next day, after a weekly score the coming week, after a month
  the coming 30 days, after a year the coming year.
- **Possible relationships:** a fixed list from physics and ecology, each with a direction. For example:
  - precipitation surplus, precipitation (+) and evaporation (−) → soil moisture and groundwater (more water =
    shallower);
  - precipitation surplus and precipitation (+) → river discharge;
  - temperature, humidity and wind → evaporation;
  - highest temperature, humidity, wind and precipitation → fire risk (the input of the FWI);
  - wind (dilution), precipitation (wash-out), temperature and humidity → nitrogen dioxide, fine particles and ammonia.
  - Precipitation deficit and surplus are calculated from precipitation and evaporation: those relationships are
    called *formula*.
- **Searched at this place:** whether a relationship holds here, and after how long, follows from the data of the
  place itself. Where water drains away quickly, precipitation → groundwater is not visible and does not count.
  - Windows of the length of the score (day, week or 30 days), without the season: minus the same window in the other
    years (at least two).
  - Per cause and delay (the same period, 1 week, 2 weeks or 1 month earlier) the regression
    *next = c + φ·now + b·cause*, over windows that do not overlap (at least 30). The current level of the measure
    itself is included, so a slow measure (groundwater) is not attributed to a cause.
  - The relationship counts if the cause clearly adds something (t ≥ 3, partial r ≥ 0.2) in the right direction. The
    clearest delay wins. With a monthly window only the same month or one month earlier.
- **The expectation:**
  - a forecast of the measure itself that covers the period (day and week; air 4–5 days) comes first;
  - otherwise the clearest relationship whose cause is known in the right window: measured, or from the weather
    forecast;
  - otherwise the monthly forecast (see [Forecasting](#forecasting)).
  - A year is too long for these relationships: then only the monthly forecast.
  - The expectation never counts in the score.
- **Better or not:** the expected value gets the same rule as the score (the limit, or the same days in earlier years).
  At least 10 points difference or a different assessment (good, attention, poor) is *will probably improve* or *will
  probably get worse*; through a relationship the change must also be at least half the usual error of the
  relationship. Otherwise: *will probably not improve*.
- **The reason** is only given if the cause pushes the same way as the outcome, by at least a quarter of the usual
  error. A cause in the same period is compared with now, as in the chart (*more wind is expected*); an earlier one with
  what is usual (*more precipitation fell than usual*), with the delay added.
- In the analysis all relationships are in one table: per week, whether and after how long they are visible here (with
  the partial r), and what the cause does in the coming week compared with the past week.

## The explanation when comparing

`shared/contrast.ts` and `src/features/compare/explain.ts`. Two monthly series are compared on the months in which
both have a value: at least 12 for places, at least 3 for two years.

### Features

- **Level:** the mean.
- **Lows:** for places the 10th percentile (the lowest months without the outliers), for two years the lowest month.
- **Peaks:** the 90th percentile, or the highest month.
- **Yardstick:** each difference is measured against the usual swing, the mean distance between lows and peaks of
  both.
  - Below 15% of the swing the difference counts as "about the same".
  - Up to 40% it is "slightly".
  - Above that it is "much".
- **Timing:**
  - the calendar month with the highest mean;
  - only with at least two years, and when the season is clear (at least half the swing).
- **Coherence:** the sign counts (−0.9 is strongly opposite, not "hardly").
  - Over the year, with the season: strong from 0.7, partly from 0.4, opposite from −0.4.
  - With at least two years also without the season (the deviation from the monthly mean), with the bounds of the
    analysis (0.2, 0.4 and 0.7). Only a strong coherence says "probably the same weather".
  - If the places are more than 500 km apart and the deviations are not related, a note says that is to be expected.
- **Hemisphere:** if both places lie outside the tropics (from 15°) in different hemispheres and the peak shifts at
  least 4 months, that is called "reversed seasons", not "later".

### Patterns

The lows and peaks give one pattern (b against a):

| Lows | Peaks | Pattern |
| --- | --- | --- |
| same | same | same (or higher/lower if only the level differs) |
| same | higher | higher peaks |
| same | lower | lower peaks |
| higher | same | higher lows |
| lower | same | lower lows |
| higher | higher | higher across the board |
| lower | lower | lower across the board |
| lower | higher | swings more |
| higher | lower | swings less |

### Explanation and warnings

- **Explanation per kind of measure.** Each pattern has its own explanation for:
  - soil water;
  - groundwater (a depth: higher is deeper);
  - precipitation;
  - river discharge;
  - drought and fire risk;
  - temperature;
  - air;
  - humidity;
  - sun;
  - wind;
  - greenness;
  - observations.
- **Fact and cause apart.** First what the figures show, then "Possible causes: …". What is certain is said plainly:
  for temperature and sun how many degrees a place lies closer to or further from the equator (from 3°).
- **Two years of the same place:** the cause is that year's weather.
- **The same model cell:** if the centres are closer together than a model cell is wide (ERA5 9 km, CAMS 11 km,
  45 km outside Europe), a note says that differences mean little.

## Environment map

- **Grid:** model points around the place. The grid gets finer when zooming in, but never finer than the model.
- **Colour scale** (`fixedScale.ts`):
  - is set from the first data for a combination of area, measure, moment and model time;
  - then stays the same when zooming and panning, and values outside it get the colour of the end;
  - another measure, another moment or newer data set the scale again.

## What the plants say

- **Values:** Ellenberg values for Europe by Tichý et al. (2023), CC BY 4.0: moisture (1–12), acidity (1–9) and
  nutrients (1–9) per species. Converted with `scripts/ellenberg.mjs` to `public/data/ellenberg.json`. Indifferent
  species (x) do not count.
- **Species:** the wild vascular plants of the last 10 years in the area (GBIF, by name). Matched on genus and species,
  otherwise via the aggregate (aggr.).
- **Mean:** over the species with a value, unweighted; at least 10 species.
- **Comparing**, in rough classes (`shared/ellenberg.ts`):
  - acidity with the pH of the top 15 cm of the soil map: plants < 2.5 / 4.5 / 6.5 / 7.5 next to pH < 4.5 / 5.5 /
    6.5 / 7.5 (very acid, acid, moderately acid, neutral, calcareous);
  - moisture with the mean groundwater level of the last year (well nearby): plants < 4.5 / 6.5 / 8.5 next to deeper
    than 1.4 / 0.8 / 0.4 m (dry, fresh, moist, wet);
  - nutrients: the plants only (no measurement).
- **Fits:** at most one class apart. Both sides are rough: the soil map is a model at 250 m, the species depend on what
  was reported.

## How many species

The number of reported species follows the observers: where hardly anyone comes, a place looks poor. So Symbios
estimates how many species there are at least, with Chao1 (`shared/richness.ts`):

- **Estimate:** reported species + (n − 1)/n · f1 · (f1 − 1) / (2 · (f2 + 1)), with n the number of wild observations,
  f1 the species reported once and f2 the species reported twice (Chao 1984, bias-corrected).
- **Notice:** when less than 70% of the estimated species has been reported, it says "Few observations: probably at
  least … species" (overview, tile, Species tab). The chart shows the estimate as a dotted line.
- No estimate with fewer than two observations. It remains a lower bound: conspicuous species are reported more often.

## Greenness and canopy moisture (Sentinel-2)

`shared/satellite.ts`, through the Worker (`POST /api/satellite`; see `docs/decisions/022-satelliet.md`).

- **Indices:** NDVI = (B8 − B4) / (B8 + B4) for greenness; NDMI = (B8 − B11) / (B8 + B11) for water in leaves and
  needles.
- **Per pixel:** only vegetation and bare soil according to the Sentinel-2 scene classification (SCL 4 and 5). Clouds,
  shadow, snow, water and unclassified do not count. Images with more than 60% cloud cover are skipped.
- **Per ten days:** the least cloudy image, averaged over the area. Only counts if at least 30% of the area is
  cloud-free.
- **Per month:** the mean of the ten-day values, weighted by the number of cloud-free pixels. Each piece counts for the
  month of its middle.
- **Resolution:** 20 m (band 11). A large area is viewed more coarsely, so the bounding box has at most 4,096 pixels
  (the Veluwe about 650 m). For a mean over the area this makes little difference.
- **Costs:** Copernicus charges in processing units: bounding box / 512², bands / 3, times the number of images. The
  Worker reserves an upper bound in advance (one image per two days): a year costs 3–4 units of the daily quota.
- **Does not count in the score:** clouds make the series irregular, and a month often lags behind.

## Search

- **Order:** nature areas first (Natura 2000 and national parks by name, then the WDPA, from large to small). Then places
  by size: country, province, municipality, town, district, street, address. Within the same size a name that matches
  exactly comes first, then one that starts with it.
- **Country or province at the top:** the largest protected areas on land in that country (WDPA, without marine areas
  and UNESCO biosphere reserves). For a province within its frame.
- **Dutch areas from the WDPA** with the name of a Natura 2000 area or national park open that area with the PDOK
  boundary; other Dutch Natura 2000 parts are left out.

## Nature types

- **Habitat types:** in the habitat type map every polygon has one or more types with a share and a quality. Per type
  Symbios adds up the area (polygon × share) per quality. "Absent" (H0000) and "possibly present" (H9999) do not count.
  For the Natura 2000 areas the total is prepared in `public/data/habitattypen.json` (`scripts/habitattypen.mjs`); for
  another place in the Netherlands the site counts the polygons that touch the frame (at most 3000).
- **Land cover:** the ESA WorldCover map tiles (at most 9, zoom up to 13, so pixels of at most ±19 m) are counted within
  the boundary: each pixel gets the class with the nearest legend colour; pixels without a clear class and outside the
  boundary do not count. Fewer than 50 pixels: no result.
