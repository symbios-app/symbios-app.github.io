# Usage

This guide walks through every page and feature of Symbios. Every choice you make (tab, period, measure,
comparison) is stored in the page address. Copying and sharing a link gives the other person exactly the same view.
The available addresses are listed in [API and links](api.md).

## Home page and tools

- **At the top** you search for a place (see below).
- **Below the ground** are the tools, one group per layer:
  - *View and compare:* map layers, compare, report.
  - *Look ahead:* forecast, find relations.
  - *Use the data:* export to Excel, own data.
  - *Follow:* follow and warnings.
- **A tool** (`/tools/<tool>`) first asks for a place (search, your follow list or a well-known area) and then takes you
  to the right spot on the dashboard, for example Analysis at the forecast. Compare opens straight away.
- **Export to Excel** stays on the tool page:
  - choose per day, week, month or year and the period (by default everything since 2016);
  - the file (.xlsx) has three sheets: *Data* (all series side by side), *Notes* (per series the unit, source, link, step
    and first and last date) and *Spot*;
  - sums and means as on the site; a monthly or yearly series does not get finer than it is;
  - a source that does not load is mentioned; the rest still goes into the file. Satellite data is not included.
- **How it works** (`/hoe-werkt-het`, a tab in the menu): the steps, all tools, where the data comes from and who Symbios
  is for.

## Choosing a place

There are five kinds of places:

- **Natura 2000 site** (162 in the Netherlands), with the official boundary from PDOK.
- **National park** (22 in the Netherlands).
- **Protected area** anywhere else in the world (WDPA), with its boundary and type of protection (National Park,
  Ramsar Site …).
- **Place:** a point with a radius from 250 m to 5 km. This works anywhere in the world.
- **Own area:** a shape you draw on the map yourself (3 to 100 corners), also anywhere in the world.

You choose a place in one of these ways:

- **Search** (home page, Explore, Compare).
  - Type a nature area, place, street or address.
  - Nature areas come first, then places from large to small: country, province, municipality, town, street, address.
  - For a country or province its largest nature areas are listed too. If the country has exactly the name you typed
    ("Costa Rica"), they come first.
  - **Enter** picks the top result (marked ↵), even while the results are still on their way.
  - A country or province opens on Explore as a frame on the map, with the largest nature areas in view next to it.
  - Places and addresses come from PDOK in the Netherlands (down to the house number) and from Photon
    (OpenStreetMap) elsewhere. The country is shown, for example "Manhattan, New York – United States".
  - For a place outside the Netherlands the radius adapts to its size, up to 5 km.
- **Click on the map** (Explore). You see which protected areas lie there and then choose the radius. On a phone the
  map sits right below the search box.
  - A click does not zoom in: the map stays put. Zoom with the scroll wheel, + and − or two fingers.
  - Next to the map are the largest nature areas in view; pan or zoom for others.
  - On the other maps (dashboard, surroundings maps) the scroll wheel only zooms after a click in the map, so the page
    scrolls normally.
  - The map starts near you: roughly (±10 km, from your IP address, without asking and without storing anything), or
    exactly if you already allowed the site to use your location. The **Go to my location** button asks for the exact
    location.
  - Protected areas of the whole world are coloured (WDPA); you can turn them off under **More options**.
- **Draw** (Explore, under **More options**). Click the corners and close the shape. A shape that crosses itself is
  refused.
- **From your follow list** (Explore, My Symbios, Compare, the tools).
- **A well-known area** (Explore, the tools): eight Natura 2000 areas as a starting point.

### Outside the Netherlands

Every place in the world works. Outside the Netherlands Symbios only uses the sources that cover the whole world
(see [Data](data.md)):

- **Weather, soil and fire risk:** available everywhere, since 2016.
- **Nitrogen dioxide and fine particles:** available everywhere. Outside Europe they come from the global air model,
  with coarser cells (about 45 km) and from mid-2022.
- **Ammonia:** only within Europe. Elsewhere an explanation is shown instead of a chart.
- **Groundwater:** only in the Netherlands (BRO wells). Elsewhere an explanation is shown.
- **Protected areas:** everywhere (WDPA), in the Netherlands with the PDOK boundaries.
- **Species (GBIF), soil map (SoilGrids) and environment maps:** work everywhere.
- **The map:** the grey PDOK map in the Netherlands, OpenStreetMap in the same grey style elsewhere.

Seasons follow the hemisphere: in the southern hemisphere the growing season (for the precipitation deficit and the
score) runs from October to March. Fire risk uses the day length of the latitude.

## The dashboard of a place

At the top are the name, the kind of place, the area and buttons to **follow** the place (★), open the **report**
and **share a link**. For a place it says "Circle of 1 km around Boxtel", with a list to change the radius. Below
them are the time choice and the tabs.

### Time choice

One choice drives everything: the condition, the tiles, the map, the species and the charts.

- **Period:** day, week (default), month, year, 5 years, all or custom dates (from–to).
  - The condition covers the same day, week, month or year. With 5 years, all or custom dates it covers the last year.
  - A chart of one day is one point: with Day the charts show a week.
- **View** (only on the theme tabs):
  - **Per:** automatic, day, week, month or year. Automatic picks a step that suits the period.
  - **Show measures:** draws your own measures as lines in the charts.
  - **Show reference values:** draws the limit (for example the WHO guideline) as a line in the chart.

A chart can get its own period. It then says **Adjusted**, with a button back to the period at the top. The default
can be changed under [Settings](#settings) → Advanced. A daily chart that runs up to yesterday shows the forecast for
the coming days behind it as a dotted line (weather 7 days, air 4–5).

Every chart has an axis title on the left with the quantity and unit ("Groundwater level (m below ground)"). The time
axis shows months ("Jan", "Feb"; the year at January when the chart covers more than 12 months), and days ("30 Nov")
when it covers less than two months. The axis starts at 0, except for temperature, pH and heights relative to NAP:
there 0 means nothing. Below the title it says which days or months the chart really shows. Table and export are
under **More**.

### Overview

- **Warnings** that you set yourself and that are currently exceeded.
- **What do you want to know?** Questions in plain language (drier than normal, fire risk, nitrogen, species, nature
  types, compare). A question opens the tab and the chart with the answer.
- **Themes:** biodiversity, water, soil, climate and weather, air and nitrogen. Each shows the real measured value of
  the measure that scores worst (with the limit or what is usual) and a status (good, attention, poor); under Settings
  you can choose a score from 0 to 100 instead. Click a theme to go to its tab.
- **What plays a part:** one line per measure that needs attention or gets worse:
  - a sentence saying whether it will probably improve in the next period (as far ahead as the score), and why: *Will
    probably improve in the coming week, because more wind is expected*, or *Will probably not improve in the coming week*;
  - the value now and what it will probably be then, with the limit or what is usual.
  - The relationships, and how long they take to have an effect, come from the data of the place itself.
  - See [Calculations](calculations.md#what-plays-a-part).
- **Map** with the boundary of the place, wells, species observations (dark yellow) and active fires of the last ten
  days (orange, NASA FIRMS).
  - Under **Map layer** you choose one layer from the source itself: soil map, habitat types, Nature Network
    Netherlands, farm parcels (BRP, visible when you zoom in) and nitrogen deposition (RIVM), only in the Netherlands; or,
    everywhere, land cover (ESA WorldCover), protected areas (WDPA) and tree cover loss 2001–2023 (Global Forest Watch).
    With a legend; click the map for
    what the layer says at that spot. The choice is in the URL (`kaartlaag`).
- **Condition** (at the top, above the tabs): the assessment and how many measures are good (or the number from 0 to
  100), with a line saying why ("Mainly because of water and air") and the change compared with a year earlier in
  words.
  - When the worst measure of a theme is not good, it says how it compares with earlier years ("drier than all 10
    earlier years").
  - A theme with weight 0 (Settings → Score) does not count in the assessment, the reason or how many measures are
    good.
  - When there is no condition, it says what is missing and what you can do (for example choose a longer period).
  - While a source is still loading, all score panels show a spinner. If a source fails, that is reported separately.
- **How the condition is built** (folded): per part the value, what it is compared with and the assessment, and the
  condition in the same period of earlier years. How the score works is explained in
  [Calculations](calculations.md#condition-score).

### Theme tabs (Biodiversity, Water, Soil, Climate and weather, Air)

Per theme you see:

- **Why it matters**, in one or two sentences at the top.
- **Tiles** with the latest value, the change and whether it is current. A tile opens its chart below.
- **The chart** of the chosen tile, with a table view and export to CSV, SVG or PNG (under **More**).
  - **Earlier years:** a switch in the chart that puts the same period in earlier years side by side as bars (at
    most a year long). Temperature and NAP as dots: there 0 is not a natural zero.
- Measures without data are one line with the reason.
- For climate, air and soil an **environment map**:
  - A grid of model points around the place: now or on a chosen day.
  - When you zoom in, the grid gets finer, down to the model's resolution.
  - The colour scale stays the same when you zoom and pan. It is set again for another measure, another moment or a
    newer model time.
  - For soil also the pH and CEC map from SoilGrids.
- For water the **wells** in and around the area. Choose a well to see its series.
- For water in the Netherlands also **surface water**: the latest measurement of water temperature, water level and
  turbidity at the nearest Rijkswaterstaat station up to 10 km outside the area. Does not count in the score.
- For soil the **soil properties** from SoilGrids at the place. This is a model estimate, not a measurement.
  - Tiles for the top 5 cm: texture (clay, silt and sand, with the texture class), pH, CEC, organic carbon,
    nitrogen, C/N ratio, bulk density and gravel.
  - A soil profile down to 2 m: for each layer the texture as a bar and the main properties.
- For biodiversity also **greenness and canopy moisture** from Sentinel-2, per month. They only load when you open the
  tab.
- For biodiversity the **nature types**:
  - **Habitat types** (Netherlands only): per type the area and the quality (good, moderate, poor, unknown) from the
    habitat type map. For a Natura 2000 area the whole area; for another place the polygons that touch its frame.
  - **Land cover** (everywhere): the share of trees, grassland, cropland, water, built-up … within the boundary (ESA
    WorldCover 2021).
- For air also the **measurement at the nearest station** (Luchtmeetnet in the Netherlands, OpenAQ elsewhere) as a
  second line, per day or week over the last five weeks.

Measures per theme:

- **Water:** groundwater level (m below ground), precipitation surplus.
- **Soil:** soil moisture (0–7 cm), deep soil moisture (28–100 cm), soil temperature.
- **Climate and weather:**
  - air temperature, highest and lowest temperature;
  - precipitation, evaporation, precipitation deficit;
  - humidity, wind, sunshine (hours);
  - fire risk (FWI);
  - tiles **Frost days** and **Longest dry spell** over the chosen period, with what is usual and (for frost) how many
    frost days are expected next week. They do not count in the score.
  - Lowest temperature and sunshine only load on this tab (a second request to Open-Meteo); they are not in the
    analysis and not in the warnings.
- **Air:** ammonia, nitrogen dioxide, fine particles (PM2.5).
- **Biodiversity:** observations per month and species per year (GBIF). When few people look, it adds how many
  species there probably are at least.

### Species

The species observed in the area in the chosen period (GBIF):

- the total number of observations and species;
- the critical level for ammonia at this place (1 or 3 µg/m³) and why: how many species of lichen and moss were seen in
  the wild (see [Calculations](calculations.md#condition-score));
- the 25 most reported, filterable with chips per group (one or more at a time, or "All": birds, mammals, reptiles
  and amphibians, insects, plants, lichens and mosses, fungi) and sortable by the number of observations (click the
  column header), with the number of observations as a bar and the ammonia limit the species brings (lichen and moss
  1, other plants 3, animals none);
- when each species can be seen (per month);
- what the plants say: the mean Ellenberg values for moisture, acidity and nutrients of the wild vascular plants (last
  10 years), next to the groundwater level (well nearby) and the pH of the soil map, with "fits" or "differs" (see
  [Calculations](calculations.md#what-the-plants-say)).

Only wild observations count: not what is kept or grown in a zoo, botanical garden or petting farm. Species and
observations have the same colour everywhere: dark yellow.

Names are in Dutch in the Dutch view and in English in the English view, with the scientific name when there is no
common name.

### Analysis

- **Forecast.**
  - Choose a measure, or an own series from the group "Own measurements".
  - Set:
    - the method (automatic by default);
    - how much of the past to use (3 years, 5 years or all);
    - how far ahead (3 to 24 months).
  - The band is always 95%: the real value falls inside it with 95% probability.
  - You see:
    - the forecast with its band; the days of the current month already measured count, so the first month is the
      most accurate;
    - the expected error per month ahead;
    - how accurate the method was in the test, and whether that beats the calendar-month mean.
  - If a series has fewer than 24 months, Symbios calculates earlier months from the relationship with weather, soil
    and air.
    - This only happens if that relationship passes a fair test.
    - Calculated months are dotted and labelled "Calculated".
    - See [Calculations](calculations.md#calculating-earlier-months).
- **Anomalies:** months that were unusually high or low for that time of year, with the deviation in the unit of the
  measure and how unusual the month was (very unusual or extreme).
- **Relationships:** two measures against each other, titled as a question ("Are precipitation and groundwater level
  related?"), with how strong the relationship is (r and ρ), the number of months, a trend line and one sentence as
  conclusion.
  - You can choose a delay (0 to 6 months) and remove the season.
  - A relationship is not proof of a cause.
- **All relationships:** every relationship Symbios knows (for example precipitation surplus → soil moisture), with
  its direction, how strong it is here and what the forecast for the coming week says about the cause.

### Management

- **Recalculate:** fetches the sources again and recalculates the score. This is possible at most once every ten
  minutes, to spare the sources.
- **Warnings:** set a limit, for example "ammonia above 3 µg/m³".
  - You see the warning on the dashboard and under My Symbios.
  - Only current measurements count: at most a week old.
- **Measures:** record what was done in the area, with a date and a note. They appear as lines in the charts.
- **Upload own measurements:**
  - A CSV with two columns: date (`YYYY-MM-DD` or `DD-MM-YYYY`) and value.
  - Separated by semicolon, comma or tab; decimals with a point or comma.
  - A header row is allowed; at most 20,000 rows and 2 MB.
  - Rows that do not fit are skipped, with the reason.
  - There is an example file to download.
  - The file stays in your browser.
  - An own series then appears in the Analysis tab, to forecast and to compare with the other measures.

## Report

The report (`/gebieden/…/rapport`) puts the condition, the course of the main measures, the most reported species of
the last year, the recorded measures and the sources on one page that you can print or save as PDF.

## Compare

On `/vergelijken` you put places or years side by side. First you choose the places; then the measure and period
appear.

- **Places:** up to three, from search or your follow list. Choose a period.
- **Two years:** one place, two years, and which months (for example April to September).
- **Measure:** all 17 measures can be chosen.

Each place appears as soon as it has loaded; a place that is still loading is listed below.

You get a chart, a summary (mean, minimum, maximum, number of months) and below it **What does this mean?**. That
explanation has four parts:

1. **What you see**, with the numbers. For example: "The lows (the driest months) of Veluwe and Biesbosch are at
   about the same height, but the peaks (the wettest months) of Biesbosch are much higher."
2. **What that means** for that kind of measure, with **possible causes** (Symbios does not measure those). For soil
   moisture: in dry times both dry out equally far, but in wet times the Biesbosch gets wetter; possible causes are
   clay or peat against sand, or supply from a river or seepage. Each kind of measure has its own explanation. For
   temperature and sun it says how many degrees a place lies closer to or further from the equator.
3. **When the peaks come** (earlier, later, or reversed in the other hemisphere) and whether the series **rise and
   fall together**: over the year and apart from the season, also when they move in opposite directions.
4. **What to watch out for.**
   - If two places share a model cell, differences mean little.
   - Model values do not see local differences such as a ditch or a forest edge.
   - Wells can stand at different depths.

With three places, each place is described against the first. With two years, the cause is that year's weather,
not the place. How the patterns are determined is in
[Calculations](calculations.md#the-explanation-when-comparing).

## My Symbios

On `/mijn` you find:

- your **follow list**;
- your **warnings**, with a button to check them all;
- your **own measurements**.

Without an account this is only stored in this browser. If you clear your browser data or use another device, it is
gone.

## Account and groups (optional)

An account is only needed to have your data on several devices or to share it with a group.

- **Sign in** (`/inloggen`): with a link by email or with Google.
- **Groups:**
  - Create a group and share the invitation link (`/groep/<code>`).
  - Follow list, warnings and measures can be personal or belong to the group.
  - Changes by group members arrive immediately.
- **Developer:** turn on in My Symbios that you are a developer to see the Developers page.
- **Own measurements (uploads)** always stay in your browser.

## Settings

On `/instellingen`, stored in this browser:

- **Language:** Dutch or English.
- **Appearance:** light, dark or automatic.
- **Show condition as:** real value (default) or a score from 0 to 100.
- **Charts:**
  - Value axis from 0 (default; not for temperature, pH and NAP) or around the values.
  - Show: reference values, measures, weather forecast, measuring station next to the model, and Earlier years on by
    default.
- **Units:**
  - Temperature °C or °F, wind km/h, m/s, Beaufort or mph, precipitation mm or inches. The score and downloads stay in
    °C, km/h and mm. A difference in Beaufort does not exist; it is shown in m/s.
  - Groundwater below ground (default) or relative to NAP. NAP only works for wells in the Netherlands (ground elevation
    from the BRO); elsewhere it stays the depth. The score always uses the depth.
- **Maps:**
  - Background: map or aerial photo (PDOK in the Netherlands, Sentinel-2 cloudless by EOX elsewhere, less sharp).
  - Which layers are on at first on the area map: wells, observations, fires. Observations that are off are not
    fetched.
  - Environment maps: rectangles, points or both, and how much the cells blend (blur).
- **Readability:**
  - Text size normal, large or larger; motion like the device or less.
  - More details (off by default): where it was measured (model cell, distance), r values in Compare, notes on windows
    and weights, texture parts and C/N. Notices that matter (not current, source down) are always shown.
- **Score:** limits for air (WHO 2021, default; EU from 2030; EU now) and the weight per theme (0–100, 0 = not
  counted). If anything differs from the default, the condition says "Own score settings" and the report says which.
  See [Calculations](calculations.md).
- **Advanced** (button at the bottom): the default choices for every place.
  - Period (a week by default) and step in charts.
  - Forecast: method, how far ahead and base period.
  - A choice in a shared link takes precedence; without one, the viewer's default applies.
- **Reset everything** resets all choices above, except those under Language and appearance.

## Admin

On `/beheer`, for admins only (the link is then at the bottom of the page):

- **Users and groups:** numbers of users (and how many were active this week), groups, followed places, measures and
  warnings.
- **API usage:** per source how many calls today and this minute, against the limit, and whether the source is on or
  blocked.
- **Storage:** how full the database is, per table its size and how long rows are kept.
- **Changing limits:** per source per minute and per day, or switched off; the storage limits (clean up and
  read-only, at most 480 MB).

## Other pages

- **Sources** (`/bronnen`): for each source what Symbios does with it, where and how finely it applies, which period it
  covers, its licence, which measures come from it and what to keep in mind; also the reliability levels, what is missing,
  privacy and links to the calculations.
- **Developers** (`/developers`, only for admins and developers): the API, the components
  (`/developers/componenten`), the changelogs (`/developers/changelogs`) and the API test page (`/developers/api-test`).
- **Documentation** (`/documentatie`): this documentation, with the changelogs of all versions (`/documentatie/changelogs`).
