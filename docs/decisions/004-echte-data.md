# 004 – Echte data, overal, rechtstreeks vanuit de browser

## Context
De gebruiker wil geen voorbeelddata en wil elke plek even goed kunnen bekijken (30-11-2026). De Worker kan
dat nog niet leveren: de budgetmigratie is niet uitgevoerd, dus `guarded()` weigert elke aanroep.

## Besluit
- Alle voorbeelddata is verwijderd. Wat geen open bron heeft, wordt niet getoond (waterkwaliteit van
  oppervlaktewater, stikstofdepositie, broedvogelindex, provincie en beheerder).
- De browser roept de open bronnen rechtstreeks aan (`src/data/live/`). **Dit is een tweede, uitdrukkelijke
  uitzondering** op de regel in `001-budgetbewaking.md`.
- Een gebied is een verwijzing die alles bevat: Natura 2000, nationaal park, punt met straal of eigen vlak.
- Maatregelen en de volglijst legt de gebruiker zelf vast; ze blijven in de eigen browser.
- Score: lucht tegen advieswaarden; grondwater, bodemvocht en droogte tegen dezelfde plek in eerdere jaren.
  Biodiversiteit telt niet mee (waarnemingen volgen de waarnemers).

## Zuinig met de bronnen
Antwoorden worden in de browser bewaard (IndexedDB, 6 uur tot 180 dagen), aanvragen per bron na elkaar met
een minimale tussentijd, en bij 429 wachten en opnieuw. Een storing van één bron raakt de rest niet.

## Gevolgen
- Er is geen gezamenlijk budget over bezoekers: grenzen gelden per apparaat. Open-Meteo is alleen gratis
  voor **niet-commercieel** gebruik; bij commercieel gebruik of veel bezoekers moet dit via de Worker met
  `guarded()` en een gedeelde cache.
- Bezoekers' IP-adressen gaan naar de bronnen, samen met de bekeken coördinaten.
- Weer, lucht en bodem zijn modelwaarden op het middelpunt (9–11 km); dat staat bij het gebied vermeld.
- SoilGrids is regelmatig traag of onbereikbaar; de bodemeigenschappen ontbreken dan.
