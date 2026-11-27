# 002 – API-verkenner online (tijdelijk)

## Context
Om te zien wat Open-Meteo, SoilGrids, PDOK Natura 2000 en BRO kunnen leveren is er een testpagina op
`/apitest`. De Worker met `guarded()` is nog niet aangesloten.

## Besluit
De pagina gaat mee in de productiebuild (tweede ingang in `vite.config.js`) en roept de API's
rechtstreeks vanuit de browser aan. Dit is op verzoek van de gebruiker een uitzondering op de regel
in `001-budgetbewaking.md`.

## Gevolgen
- De pagina is openbaar. Ze gebruikt geen sleutels en geen database.
- Aanvragen komen vanaf het apparaat van de bezoeker, zonder budgetbewaking; alleen een cache zolang
  de pagina open is. Weerkaartpunten worden 15 minuten (hoogte 30 dagen) in de browser bewaard.
- Open-Meteo: alleen niet-commercieel gebruik. SoilGrids: fair use van 5 aanvragen per minuut.
- Verwijderen zodra de echte app deze bronnen via de Worker toont (uiterlijk na fase 3):
  `apitest.html`, `src/apitest/`, de ingang in `vite.config.js` en de dependency `leaflet`.
