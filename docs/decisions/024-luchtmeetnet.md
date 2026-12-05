# 024 – Gemeten lucht bij meetstations (Luchtmeetnet)

## Context

- Stikstofdioxide, fijnstof en ammoniak kwamen alleen uit CAMS: een model van ±11 km. Luchtmeetnet (RIVM en partners)
  meet ze echt, maar alleen op stations, vaak langs wegen of in steden.
- De API (`api.luchtmeetnet.nl/open_api`) heeft geen sleutel en staat open voor de browser (CORS), maar geeft hoogstens
  7 dagen per aanvraag en 100 aanvragen per 5 minuten. De stationslijst heeft geen coördinaten.

## Besluit

- Stations met ligging in `public/data/luchtmeetnet.json`, eenmalig gemaakt met `scripts/luchtmeetnet.mjs`.
- Op de tab Lucht, alleen in Nederland: per stof het dichtstbijzijnde achtergrondstation tot 25 km buiten het gebied,
  landelijk (`Regional`) vóór stedelijk (`Municipal`); verkeer, industrie en `Other` (gemengd: havens,
  industrieterreinen) tellen niet (`shared/stations.ts`). Uurwaarden van de laatste ±5 weken, per hele week (maandag tot
  maandag) één aanvraag: afgelopen weken 30 dagen bewaard, de lopende week 1 uur. Hoogstens 15 aanvragen per gebied.
- Daggemiddelde in Nederlandse tijd met minstens 18 uren; negatieve uurwaarden tellen niet mee.
- Een tweede lijn in de grafiek (per dag of week), met legenda, kolom in tabel en CSV, en eigen bronvermelding.
- **Niet in de score**: het station meet zijn eigen plek. CAMS blijft de basis (lange reeks, elke plek, verwachting).

## Gevolgen

- Een controle van het model met een echte meting, zonder Worker of opslag.
- Geen lange historie: die vraagt per week een aanvraag. Voor meer jaren is de bulkdownload van RIVM nodig (later, via
  een script en Supabase).
- De stationslijst veroudert langzaam; het script opnieuw draaien als het meetnet verandert.
