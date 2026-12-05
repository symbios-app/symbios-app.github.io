# 022 – Satelliet: Sentinel-2 via de Worker

## Context

- Fase 5 (`docs/SPEC.md`): groenheid en kroonvocht uit Sentinel-2, via de Copernicus Statistical API, alleen
  gemiddelden per gebied (geen beelden).
- De gratis laag van de Copernicus Data Space (CDSE): 10.000 aanvragen en 10.000 processing units (PU) per maand. Eén
  PU is 512 × 512 pixels, 3 banden, 1 opname; elke opname in de gevraagde periode telt, ongeacht de intervallen.
- De clientsleutels mogen niet in de browser. Het OAuth-token moet hergebruikt worden tot het verloopt en mag nooit
  gelogd worden.

## Besluit

- **Route** `POST /api/satellite` met `{ shape, year }`: per tien dagen de minst bewolkte opname, met een pixelmasker
  (alleen begroeiing en kale grond), gemiddelde NDVI en NDMI over het gebied (`shared/satellite.ts`,
  `worker/sources/copernicus.ts`).
- **Kosten:** het kader heeft hooguit 4.096 pixels (nooit fijner dan 20 m), dus een jaar kost hooguit ±4 PU. De Worker
  reserveert vooraf een bovengrens (een opname per twee dagen) als `cost` in `guarded()`. Zo houdt het dagquotum van
  `copernicus-sh` ook de processing units onder de maandgrens.
- **Token:** opgehaald via `guarded()` met `remember: false` (telt mee in het quotum, komt nooit in de database), daarna
  in het geheugen van de Worker tot een minuut voordat het verloopt. Bij 401 wordt het vergeten.
- **Cachesleutel:** SHA-256 van de afgeronde vorm (±10 m) plus het jaar. Niet via `gridKey()`: een vlak is geen punt.
  Het aantal sleutels groeit alleen met nieuwe gebieden en het dagquotum begrenst de kosten.
- **Bewaren:** afgelopen jaren 180 dagen in de Worker en 90 in de browser, het lopende jaar 1 dag (SPEC §4: 24 uur).
- **Site:** laadt de satelliet alleen op de tabbladen Biodiversiteit en Analyse, en vraagt eerst aan `/api/health` of de
  sleutels er zijn; zo niet, dan "nog niet beschikbaar" zonder aanvragen. Maandwaarden, niet in de score.

## Gevolgen

- Een nieuw gebied kost bij het eerste bezoek ±10 aanvragen (2017 tot nu), samen ±30–40 PU. Daarna delen alle bezoekers
  de cache.
- Met het dagquotum van 300 kunnen er zo ongeveer acht nieuwe gebieden per dag bij.
- Werkt pas als `WORKER_TOKEN` gezet is (`scripts/worker-token.mjs`, zie `020-worker-toegang.md`).
- Nog niet: radar-bodemvocht (Sentinel-1), Landsat vóór 2017, satelliet in de score of op de kaart.
