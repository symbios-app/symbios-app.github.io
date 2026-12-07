# 015 – Standaard een week, instelbare standaardkeuzes en klimaat het hele jaar

## Context

- De gebruiker wil dat de toestandsscore, de periodebalk en de grafieken standaard over een week gaan, en dat die
  standaardtijden (en meer) aan te passen zijn onder Instellingen.
- "Klimaat en weer" had soms geen score terwijl de grafieken wel gegevens toonden. Het thema bestond alleen uit het
  neerslagtekort, en dat telt voor een dag, week of maand alleen in het groeiseizoen. Met een week als standaard zou
  het thema van oktober tot en met maart altijd leeg zijn.

## Besluit

- **Standaardkeuzes** staan in de browser (`defaults` in `src/data/local.ts`):
  - toestandsscore, periodebalk, grafieken, stap en "zelfde periode, eerdere jaren";
  - voorspellen: methode, hoe ver vooruit, basisperiode en band;
  - advieswaarden en maatregelen in grafieken.
- Alle periodes staan standaard op een week. Een grafiek van een maandreeks staat minstens op een jaar en een
  jaarreeks op alles (`chartRange`), anders staat er hooguit één punt.
- Instellingen heeft een knop **Geavanceerd** die deze keuzes toont.
- De URL gaat voor. Een keuze die gelijk is aan de eigen standaard komt niet in de URL. Een andere keuze wel, ook
  "jaar" (`score=jaar`) en "maatregelen aan" (`maatregelen=aan`).
- **Klimaat en weer** krijgt het neerslagoverschot erbij (neerslag min verdamping, gemiddeld per dag, tegen eerdere
  jaren, lager is slechter, ondergrens voor de spreiding 0,3 mm per dag). Dat telt het hele jaar.

## Gevolgen

- Oude links zonder `score=` tonen nu de standaard van wie kijkt (een week), niet meer een jaar.
- In de winter bestaat klimaat en weer alleen uit het neerslagoverschot. In het groeiseizoen is het het gemiddelde
  van tekort en overschot.
- De uitleg onder de score is ingekort tot de periode; de advieswaarden staan in de tabel en in de documentatie.

> Bijgewerkt door 029: de vier standaardperiodes zijn één standaardperiode geworden (`defaults.period`).
