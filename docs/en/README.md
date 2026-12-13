# Symbios documentation

Symbios shows how a nature area is doing: water, soil, drought, fire risk, air and nitrogen, and which species are
seen there. Every place works equally well. It can be a Natura 2000 site, a national park, a point with a radius or
a shape you draw yourself, in the Netherlands or anywhere else in the world.

Symbios only shows real data from open sources. Anything without a source is left out, or shown as an empty state
with an explanation. Calculated values, such as forecasts and back-calculated months, are always recognisable as
such.

## The documents

| Document | For | About |
| --- | --- | --- |
| [Usage](usage.md) | Everyone | Every page and feature: search, the dashboard, analysis, compare, own measurements, account |
| [Data](data.md) | Everyone | All sources, what they deliver, how current they are, where they apply (Netherlands or world) and licences |
| [Calculations](calculations.md) | Anyone who wants to know how it works | Score, forecasting, back-calculation, fire risk, precipitation deficit, anomalies, relationships, the explanation when comparing |
| [Development](development.md) | Developers | Architecture, folders, commands, checks, budget guard, Supabase, deployment |
| [API and links](api.md) | Developers and advanced users | The Worker API and the site's addresses (URLs), so you can share or build any view |
| [Changelogs](../../changelogs.md) | Everyone | What changed in each version and, from V3.5 on, who asked for it |

This documentation is also on the site, under `/documentatie`, in Dutch and in English. The Dutch version is in
`docs/nl/`.

## In short

- **Search and choose:** search for a nature area, place or address (worldwide), click on the map or draw a shape.
- **Dashboard per place:** a condition score from 0 to 100, tiles with the latest values, charts per theme, an
  environment map, the species seen there, and a report to print.
- **Analysis:** forecasts up to two years ahead with a fair test, finding anomalies, searching for relationships
  between measures, and forecasting own measurements (for example pH).
- **Compare:** two or three places, or two years of the same place, with an explanation of what the difference
  means.
- **Own data:** a follow list, warning limits, measures and own measurements (CSV). Without an account in your
  browser; with an account also shared with a group.

## Key decisions

The background of decisions is in `docs/decisions/` (in Dutch), for example `003-platform.md` (the structure),
`004-echte-data.md` (only real data), `008-voorspellen.md` (forecasting), `009-meer-reeksen-en-terugrekenen.md` (more
series and back-calculation) and `010-wereldwijd-en-vergelijken.md` (worldwide use and the compare explanation).
