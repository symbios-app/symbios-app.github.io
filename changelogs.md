# Changelogs

Newest version first. From V3.5 on, each change says who asked for it. Nederlandse versie: [changelogs.nl.md](changelogs.nl.md).

## V3.7:
<!-- 2026-12-18 -->
- added the tools below the ground on the home page: map layers, compare, report, forecast, find relations, export to Excel, own data, and follow and warnings; each tool first asks for a spot (requested by a user)
- added an Excel export with all series of a spot per day, week, month or year, with the source of each series (requested by a user)
- added a "How it works" tab, with the steps, the tools, where the data comes from and who it is for (requested by a user)
- changed the text on the home page: "Know how your nature area is doing." (requested by a user)

## V3.6:
<!-- 2026-12-18 -->
- changed search: nature areas first, then places from large to small; a country or province lists its largest nature areas (requested by an expert)
- added Enter to pick the top search result (requested by an expert)
- changed the Explore map: a click no longer zooms in, a country opens as a frame with the largest nature areas in view, and other maps only zoom with the scroll wheel after a click (requested by an expert)
- made the score load faster: the weather arrives in a few seconds instead of half a minute, and what the score needs goes first (requested by a user)
- added "What do you want to know?" questions on the overview and a short line per theme on why it matters (requested by a user)
- added nature types on Biodiversity: habitat types with area and quality in the Netherlands, and land cover everywhere (requested by a user)

## V3.5:
<!-- 2026-12-13 -->
- added the changelogs of all versions to the documentation and the Developers tab, in Dutch and English (requested by the developer)
- added who asked for a change to the changelogs (requested by the developer)
- added the missing building blocks to the components page, such as the card, the filter buttons and the loading circle (requested by the developer)

## V3.4:
<!-- 2026-12-12 · 6031d68..14c65bf -->
- added settings for charts: axis from 0 or around the values, and forecast, measuring station and earlier years on or off by default
- added a choice of units: °F, m/s, Beaufort, mph and inch
- added groundwater relative to NAP (Dutch sea level) for Dutch observation wells
- added an aerial photo as map background, and map layers that can be on or off by default
- added text size, less motion and "Show more details" (technical lines are now hidden by default)
- added a choice of air limits for the score: WHO 2021, EU from 2030 or EU now
- added a weight per theme for the score; the condition then says "Own score settings"
- fixed themes with weight 0 still showing up in the explanation of the score
- fixed the wind unit on the English surroundings map
- changed CSV exports so the unit is in the column header

## V3.3:
<!-- 2026-12-12 · 2ba337b..4c66f19 -->
- changed the explanations on the compare page so they are more honest: causes we do not measure are now "Possible causes"
- changed the words for relationships so they match how strong they really are
- changed the compare page so it takes the opposite seasons of the southern hemisphere into account
- changed loading so pages are faster: fewer requests for species, and water no longer waits for all wells
- changed the compare page so each spot appears as soon as it is ready
- fixed sources refusing requests because the site asked too quickly

## V3.2:
<!-- 2026-12-11 – 2026-12-12 · 50e8615..b18ee30 -->
- added the staff gauge to the real values, so you can see if "attention" is almost good or almost bad
- added an estimate of the number of species when there are few sightings
- changed charts so the axis starts at 0, except for temperature, pH, NAP and air pressure
- removed active fires from the score; they are now only on the map
- fixed the percentages in "How the score is built up", which now add up to exactly 100%

## V3.1:
<!-- 2026-12-11 · 1d230cf..f8bd1f0 -->
- added protected areas for the whole world, on the map and as areas you can open
- added a "Go to my location" button; the Explore map now starts near you
- added groundwater wells in France and the United States
- added river discharge for spots near a river
- added elevation, slope and position in the landscape to the Soil tab
- added map layers for protected areas and tree cover loss worldwide
- added air measuring stations outside the Netherlands (OpenAQ) and active fires (NASA FIRMS)
- changed the score so it uses all groundwater wells within 500 m, up to five
- changed the Developers pages so only admins and developers can see them

## V3.0:
<!-- 2026-12-07 · 830a135..07e4ce7 -->
- added one time choice above the tabs that controls the condition, tiles, map, species and charts
- added the reason to the condition: which themes pull it down, and the change from a year earlier
- added a clear error page when an area cannot be loaded, with "Try again"
- changed the tiles into buttons that open the chart below them
- changed the overview so the details of the score are collapsed
- changed the Explore page so the map comes right below the search field
- on the homepage, replaced the feature list with three short steps and made the text in the search field shorter
- made small text larger and buttons on phones easier to tap

## V2.9:
<!-- 2026-12-06 · c2decd3..271c212 -->
- added map layers: soil map, habitat types, Dutch nature network (NNN) and land cover
- added map layers for human influence: farm fields and nitrogen deposition
- added frost days, sunshine and the longest dry period to Climate and weather
- added surface water from Rijkswaterstaat to the Water tab: water temperature, water level and turbidity

## V2.8:
<!-- 2026-12-06 · 385ff8c..9680ef5 -->
- added stricter security: minimal database rights, private live updates, security headers and limits on the API
- added axis titles with units to every chart, and month names on the time axis
- added filters per species group and sorting by number of sightings
- changed numbers and units so they are written the same way everywhere, in Dutch and English
- changed the analysis page: relationships as a question with a one-sentence conclusion, and "How unusual" for odd months
- fixed lines in charts running through gaps without measurements

## V2.7:
<!-- 2026-12-06 · d561ed0..0921177 -->
- added measured air quality from the nearest Dutch station (Luchtmeetnet) next to the model
- changed "What plays a part": relationships are now tested per spot, also with a delay
- changed "What plays a part" to one sentence per measurement, such as "Will probably improve coming week, because …"
- updated development packages with known vulnerabilities

## V2.6:
<!-- 2026-12-05 · 69b3ee3..7174b9f -->
- added satellite data from Sentinel-2: greenness and canopy moisture per month
- changed the condition so it shows the real measured values by default; 0–100 is now a setting
- changed the water score so it works everywhere, also without an observation well
- changed Climate and weather so fire risk counts in the score
- changed how far "What plays a part" looks ahead: as long as the period of the score
- changed how past weather is stored, so far fewer requests are needed
- changed the server so it uses its own key with minimal rights for the database

## V2.5:
<!-- 2026-12-05 · 46d841c..d4eef37 -->
- added an admin page with API usage, storage, users and limits
- added an ammonia limit per spot, based on the lichens and mosses that grow there
- added "what the plants say": moisture, acidity and nutrients according to the wild plants
- changed sightings so only wild animals and plants count
- fixed the species count, which stopped at 10 species

## V2.4:
<!-- 2026-12-05 · 8f9e51b..2f4eafa -->
- added the weather forecast for the coming days as a dotted line in charts
- added Settings → Advanced with your own default choices
- changed forecasts so they use the days already measured this month and the expected weather
- changed the default period to one week
- fixed Climate and weather having no score outside the growing season

## V2.3:
<!-- 2026-12-05 · d7f16b5..5cd5f89 -->
- added "What plays a part": why a measurement is good or bad and what the coming week will probably do
- added ten soil properties at six depths, with a soil profile
- changed dates so a year is never written with two digits ("Dec 26" looked like 26 December)
- changed the colour of species and sightings to dark yellow, and grouped the tabs
- removed explanations that added nothing and made many texts shorter
- fixed messages that appeared twice on the Water and Air tabs

## V2.2:
<!-- 2026-12-04 · bdfc1b4..9b78997 -->
- added the Sources page, which replaces Methodology: per source what it provides, where, the period and the licence
- on the homepage, made the valley flow into the ground with grass, roots and stones instead of a hard edge
- on the homepage, removed the text below the title
- on the homepage, made the search field fit on phones
- fixed the contrast of selected buttons in dark mode

## V2.1:
<!-- 2026-12-04 · acef7d9..41d6dc4 -->
- added a new design with the valley across the whole homepage, by day and by night
- added soil layers that you pass while scrolling down the homepage
- changed the colours of the whole site to lilac and navy blue, with new headings
- changed the search field on the homepage to a rounded one with the button inside

## V2.0:
<!-- 2026-12-04 · a4cdd5c -->
- added support for every place on earth, with worldwide search and the local time zone
- added explanations on the compare page of what a difference means
- added documentation in Dutch and English, also on the site
- changed species names to English in the English version

## V1.7:
<!-- 2026-12-04 · 6e7c28f..cbde48c -->
- added an automatic forecasting method, tested on up to 48 earlier moments
- added seven measurements, including humidity, wind, evaporation, deep soil moisture and fire risk
- added your own uploaded measurements to forecasts and relationships
- added calculated earlier months for measurements that are too short, only when the test is good enough
- changed the uncertainty band so it matches how far off forecasts really were

## V1.6:
<!-- 2026-12-03 · 600b261..35515a6 -->
- added loading circles to every place that shows the score
- added a message when a source does not answer
- changed the colour scale of the surroundings map so it stays the same when you zoom or move
- fixed the score for air differing too much between a day, a week and a month
- fixed the precipitation deficit always scoring 100 in winter

## V1.5:
<!-- 2026-12-02 – 2026-12-03 · b4c2a9c..22763bf -->
- added our own logo in the header and the browser tab
- added a colour per subject: nature, water, soil, heat, drought and air
- added a footer with language and display
- changed the design to the style of apple.com, with calm tiles and floating tabs
- changed the homepage with a dark opening section and subtle effects

## V1.4:
<!-- 2026-12-01 · 283a8f3 -->
- added a tab bar at the bottom on phones
- changed the design to the style of iOS: grey and white surfaces, switches and sliding buttons
- changed the site so it follows your device settings for less motion and more contrast

## V1.3:
<!-- 2026-11-30 · 3a613d7..474c03a -->
- added optional accounts, with an e-mail link or Google
- added groups to share warnings, measures and followed areas, updated live
- added a separate period for each chart
- changed the score and tiles so measurements older than a week no longer count as current

## V1.2:
<!-- 2026-11-30 · b57449c..fd51529 -->
- added a map of the surroundings for climate, air, soil and water, with more detail when you zoom in
- added a comparison with the same period in earlier years
- added a Settings page with language, theme and map display
- added a button to calculate the score again

## V1.1:
<!-- 2026-11-30 · 333e819..ae8a284 -->
- added a score per day, week, month or year
- changed the score so only sources close enough to the area count
- changed the total score so one bad theme can no longer be hidden by the others
- fixed air above the guideline value still scoring as good
- fixed the active tab falling out of view on small screens

## V1.0:
<!-- 2026-11-30 · 4fd1436..2b97c89 -->
- added real data from open sources and removed all sample data
- added the same dashboard for every spot: a nature area, a national park, a point with a radius or a shape you draw
- added forecasts, unusual months and relationships between measurements
- added a page to compare spots or years
- added your own warnings, measures and measurements (CSV upload)
- added My Symbios, a printable report and the Methodology page
- added export as CSV, SVG and PNG
- changed the homepage title to "How is nature doing at this spot?"

## beta7:
<!-- 2026-11-30 · f7b74ed -->
- added a real homepage with a map and featured areas
- added an overview of 14 nature areas with search, filters and sorting
- added a health score, still based on simulated sample data

## beta6:
<!-- 2026-11-29 · daa3f92 -->
- added the base of the new platform: layout, navigation and reusable components
- added Dutch and English, and light and dark mode
- changed the address of the API test page to /developers/api-test
- removed the old test homepage

## beta5:
<!-- 2026-11-28 · dd1ba18..955322e -->
- added our own server (Worker) and a tab with KNMI weather data, not yet tested with real KNMI answers
- added a forest map
- added more layers to the combined map, such as air quality, sightings and wells
- added a setting for how smoothly colours blend on the maps
- changed the observation wells: faster, better spread out and with a filter on period

## beta4:
<!-- 2026-11-28 · 12901b8..d7ef393 -->
- added following a nature area, or one you draw, and viewing only that area
- added the forest type of a spot
- added groundwater as a map that covers the whole area
- changed the colours so every map has good contrast by default

## beta3:
<!-- 2026-11-27 – 2026-11-28 · 4b2cd64..1b5be18 -->
- added colour maps with adjustable colour scales, and history when you click a point
- added a combined map with several layers and calculations
- added air quality, observation wells, species sightings, elevation, soil map, fire maps and a search bar
- changed the weather requests so the daily limit is reached less quickly
- fixed the map: a white screen with soil data and drawn layers that stayed invisible

## beta2:
<!-- 2026-11-27 · 13e907c..1d8f912 -->
- added an API test page at /apitest with weather, soil, Natura 2000 areas and groundwater
- added the basis for strict limits on API usage and storage

## beta1:
<!-- 2026-11-27 · 2d16689..398bf43 -->
- added the first test website: the temperature in Amsterdam with history and analysis
- added storage in Supabase, with a cache so fewer requests are needed
- changed the hosting from GitHub Pages to Cloudflare
