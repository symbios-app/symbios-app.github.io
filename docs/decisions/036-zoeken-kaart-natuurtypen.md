# 036 – Zoeken op grootte, een rustige kaart, sneller laden en natuurtypen

## Context

- Zoeken op "costa rica" gaf eerst Nederlandse straten; Enter deed niets.
- Een klik op de kaart van Verkennen zoomde ver in, ook als je ver uitgezoomd was.
- De score kwam na ±35 s: het weerarchief in elf jaarstukken (±30 s) en GBIF dat na ±8 snelle aanvragen weigert.
- Wie geen natuurexpert is, ziet niet wat hij met de gegevens kan. Natuurtypen ontbraken.

## Besluit

- **Zoeken** (`src/data/areas.ts`, `PlaceSearch.tsx`): natuurgebieden eerst (eigen namen, dan de WDPA op naam via
  `searchSites`, grootste eerst), daarna plaatsen op grootte (`RANKS`: land … adres). Bij een land of provincie de grootste
  WDPA-gebieden op land (`largestSites`, zonder zee en UNESCO-MAB), vooraan als het land precies zo heet. Enter kiest het
  bovenste resultaat (`topOf`). Nederlandse WDPA-gebieden met een bekende naam openen het PDOK-gebied.
- **Kaart:** een klik zoomt niet meer; alleen een gezochte plek vliegt erheen. Een land of provincie opent als kader
  (`kader` in de URL) met de grootste gebieden in beeld ernaast. Scrollwiel op Verkennen altijd, elders pas na een klik.
- **Laden:** het archief in drie stukken (zie 023). De rij per bron kent voorrang (`high`/`normal`/`low`): GBIF vraagt eerst
  wat de score en grafieken nodig hebben; losse waarnemingen en plantnamen laag. Tamme waarnemingen alleen opvragen in
  jaren waarin ze voorkomen (één aanvraag met `facet=year`). Een jaar met meer dan 1000 soorten vraagt alleen de pagina's
  vanaf 1000.
- **Uitleg:** "Wat wil je weten?" op het overzicht (vragen die het juiste tabblad en de grafiek openen) en per thema één of
  twee zinnen waarom het ertoe doet.
- **Natuurtypen** op Biodiversiteit: habitattypen uit de habitattypenkaart van BIJ12 (WFS `ndvh_habitat_tc_all`). Voor de
  132 Natura 2000-gebieden met een kartering vooraf geteld (`scripts/habitattypen.mjs` → `public/data/habitattypen.json`,
  ±37 kB); elders in Nederland live per kader (hoogstens 3000 vlakken, 30 dagen bewaard). Landbedekking overal uit de
  WorldCover-tegels, binnen de grens geteld op een canvas (`shared/landcover.ts`, 180 dagen bewaard).

## Gevolgen

- Kampina zonder bewaarde antwoorden (één meting, GBIF zonder weigeringen): score na ±7 s, alle thema's na ±15 s (was
  ±35 s en ±2 min). Weigert GBIF, dan duurt Lucht langer; het weer niet meer.
- De WDPA wordt vaker gevraagd (zoeken, gebieden in beeld); antwoorden blijven 7–30 dagen bewaard.
- `habitattypen.json` af en toe opnieuw maken (`node scripts/habitattypen.mjs [gebiedsnummers]`); de kartering verandert
  hooguit jaarlijks.
- `wmts.terrascope.be` staat nu ook in `connect-src`.
