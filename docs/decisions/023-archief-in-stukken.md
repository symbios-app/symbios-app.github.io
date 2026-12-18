# 023 – Het weerarchief in stukken

## Context

- Elke gebiedspagina vroeg het ERA5-archief van 2016 tot gisteren in één aanvraag. Open-Meteo telt elke twee weken per
  modelpunt als een aanroep: ±285 per punt, ±1.140 voor een groot gebied. De sleutel bevatte de datum, dus elke dag
  opnieuw. De gratis grens (10.000 per dag) deelt de gebruiker met eigen werk.
- ERA5 is na ongeveer drie maanden definitief (ERA5T wordt dan vervangen).

## Besluit

- `archiveParts()` in `src/data/live/weather.ts`: alles tot het eind van de maand vóór die van 92 dagen terug gaat per
  kalenderjaar en blijft 180 dagen bewaard (`era5:<punten>:<van>:<tot>`). Het laatste stuk (3–4 maanden) wordt elke dag
  opnieuw gevraagd, samen met de verwachting.
- `joinDaily()` zet de stukken per punt weer achter elkaar, zodat neerslagtekort en brandrisico (lopende systemen) over
  de hele reeks rekenen. De bewaarde stukken worden niet aangepast.

## Gevolgen

- Het eerste bezoek kost evenveel als eerst (12 kleinere aanvragen). Daarna ±7–9 aanroepen per punt per dag in plaats van
  ±285, en eens per maand ±18 voor het stuk van het lopende jaar dat definitief wordt.
- "Opnieuw berekenen" vraagt alleen het laatste stuk opnieuw; definitieve jaren veranderen niet.

## Bijgesteld (18-12-2026, 036)

Elf losse jaren duurden samen ±30 s (Open-Meteo beantwoordt ze na elkaar), één aanvraag over tien jaar ±5 s bij hetzelfde
aantal aanroepen. Nu drie stukken: alle volle jaren sinds 2016 samen, het lopende jaar tot het definitieve deel (beide 180
dagen bewaard) en het laatste stuk. Op 1 januari en eens per maand wordt één groter stuk opnieuw gevraagd.
