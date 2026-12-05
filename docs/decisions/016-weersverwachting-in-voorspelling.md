# 016 – De weersverwachting in grafieken en voorspelling

## Context

- De gebruiker wil de verwachtingen van Open-Meteo gebruiken en de komende week kunnen zien.
- Dezelfde aanvraag die de laatste dagen van het weer aanvult, gaf al 7 dagen vooruit (`Series.outlook`). Die werden
  alleen bij "Wat speelt mee" gebruikt. In `014-lopende-maand.md` stond "de weersverwachting als extra dagen: niet te
  toetsen zonder bewaarde verwachtingen".
- Open-Meteo heeft die bewaarde verwachtingen wel: de Previous Runs API geeft per uur de verwachting van 1–7 dagen
  eerder, sinds begin 2024.

## Toets

- 3 KNMI-stations (De Bilt, Eelde, Maastricht), maart 2024 – november 2026, op dag 4, 11, 18 en 25 van elke maand:
  396 momenten per soort.
- De verwachte dagen zijn nagebootst als meting plus de echte fout van Open-Meteo op die dag met die vooruitblik
  (verwachting min bijna-analyse).
- Fout van de eerste voorspelde maand, als deel van de fout van het maandgemiddelde (lager is beter):

| Soort | Zonder verwachting | Met verwachting | 80%-band: zonder / als meting / gemiddelde breedte |
|---|---|---|---|
| Temperatuur | 0,684 | 0,537 | 85% / 69% / 89% |
| Neerslag | 0,679 | 0,546 | 87% / 69% / 86% |
| Verdamping | 0,702 | 0,602 | 80% / 59% / 79% |

## Besluit

- **Voorspelling:** de verwachte dagen van de lopende maand tellen mee voor de schatting van die maand
  (`partialAhead` in `shared/monthly.ts`, optie `ahead` in `shared/forecast.ts`).
  - Als meting behandeld werd de band te smal (69% in plaats van 80%). Daarom krijgt de band de gemiddelde breedte
    van die met en zonder de verwachte dagen.
  - De toets en de gemelde fout rekenen zonder verwachting: voor eerdere momenten zijn die niet in de browser.
- **Grafieken:** bij een grafiek per dag die tot gisteren loopt, staat de verwachting als stippellijn achter de
  metingen, ook in de tabel en de CSV (gemarkeerd).
- **Lucht:** de aanvraag van CAMS loopt tot 4 dagen na vandaag. Daarmee komen ammoniak (4 dagen), stikstofdioxide en
  fijnstof (5 dagen) ook als verwachting. Het blijft één aanvraag.
- Een verwachting telt nooit mee voor de score.

## Gevolgen

- De eerste voorspelde maand is bij weer ±15–20% nauwkeuriger dan met alleen de gemeten dagen. Het meeste effect is
  er vroeg in de maand.
- De gemelde fout is iets te somber, omdat de toets de verwachting niet kan gebruiken.
- Cachesleutel lucht `lucht2` → `lucht3`.
