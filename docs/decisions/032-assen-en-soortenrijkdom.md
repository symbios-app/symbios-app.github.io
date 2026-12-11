# 032 – Assen vanaf 0 en soorten bij weinig waarnemingen

## Context

Grafieken kozen hun as rond de waarden. Kleine verschillen leken daardoor groot (een daling van 31 naar 29% zag eruit
als een instorting). Op Biodiversiteit leek een plek waar zelden iemand komt soortenarm: het aantal gemelde soorten
volgt de waarnemers, niet alleen de natuur.

## Besluit

- **As vanaf 0** in `TimeChart`, tenzij 0 geen natuurlijk nulpunt is (`startsAtZero` in `src/charts/format.ts`):
  temperatuur (°C, °F, K), pH, hoogtes ten opzichte van NAP en luchtdruk. Een grafiek kan het overschrijven met `zero`.
  De kleine lijntjes in tegels (`Sparkline`) en de spreidingsgrafiek bij verbanden laten een vorm zien en volgen de
  waarden.
- **Soorten:** Chao1 (`shared/richness.ts`) schat uit de soorten die één of twee keer gemeld zijn hoeveel soorten er
  minstens zijn. Is minder dan 70% daarvan gemeld, dan staat er "Weinig waarnemingen: waarschijnlijk minstens …
  soorten" bij het aantal (overzicht, tegel, tabblad Soorten); de grafiek toont de schatting als stippellijn.

## Gevolgen

- Schommelingen ogen kleiner en eerlijker; bij grondwater (m onder maaiveld) is 0 het maaiveld.
- De schatting gebruikt de soortaantallen die al uit GBIF komen: geen extra aanvragen. De cache van de jaren heet nu
  `gbif-jaar3` (één keer opnieuw laden).
- Chao1 blijft een ondergrens: waarnemers melden opvallende soorten vaker.
