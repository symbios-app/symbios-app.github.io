# 018 – Ammoniak per plek, uit de wilde soorten

## Context

- De gebruiker wil zien welke dieren en planten in een gebied gezien zijn, en welke advieswaarden daaruit volgen voor
  de toestandsscore.
- Dierentuinen, botanische tuinen en kinderboerderijen mogen daardoor geen erg slechte score krijgen.
- Gekozen (vraag aan de gebruiker): het kritische niveau voor ammoniak van UNECE. Dat is 1 µg/m³ waar korstmossen en
  mossen een belangrijk deel van het ecosysteem zijn, anders 3 µg/m³. Daarna, apart: Ellenberg-waarden.

## Bevindingen

- GBIF negeerde `speciesKey.facetLimit`: de site telde hoogstens **10 soorten** per periode of jaar. Alleen
  `facetLimit` werkt, tot 1.000 per aanvraag; meer via `facetOffset`. Het Dwingelderveld had in 2024 1.041 soorten.
- Dieren in een dierentuin staan nauwelijks in GBIF: bij Artis waren het vrijwel alleen wilde vogels. Botanische tuinen
  publiceren wel hun collectie: de Hortus in Leiden had 346 waarnemingen met `degreeOfEstablishment=cultivated` en een
  paar `LIVING_SPECIMEN`.
- Aandeel korstmos en mos onder de wilde plantachtige soorten (korstmos, mos, vaatplant) sinds 2016, op 13 plekken:

| Plek | Korstmos | Mos | Vaatplant | Aandeel |
|---|---|---|---|---|
| Hoge Veluwe | 58 | 19 | 122 | 39% |
| Meijendel | 170 | 100 | 681 | 28% |
| Dwingelderveld | 98 | 62 | 464 | 26% |
| Hortus Leiden | 44 | 8 | 218 | 19% |
| Schiermonnikoog | 44 | 13 | 268 | 18% |
| Blijdorp | 28 | 16 | 277 | 14% |
| Rotterdam centrum | 18 | 19 | 222 | 14% |
| Vondelpark | 29 | 16 | 304 | 13% |
| Artis | 41 | 19 | 471 | 11% |
| Gelderse Vallei (landbouw) | 28 | 5 | 351 | 9% |
| Kinderboerderij Westerpark | 8 | 1 | 124 | 7% |
| De Peel | 12 | 5 | 261 | 6% |
| Dam, Amsterdam | 4 | 1 | 75 | 6% |

## Besluit

- **Alleen wilde waarnemingen** in alles wat uit GBIF komt (`WILD` en `TAME` in `src/data/live/gbif.ts`):
  - geen `LIVING_SPECIMEN` en `FOSSIL_SPECIMEN`;
  - waarnemingen met `degreeOfEstablishment` captive, cultivated, managed of released worden afgetrokken. GBIF kan
    ze niet uitsluiten in een zoekopdracht. Eerst wordt gekeken of de plek zulke waarnemingen heeft (meestal niet,
    dan geen extra aanvraag).
- **Soorten tellen** met `facetLimit` en pagina's van 1.000.
- **Kritisch niveau ammoniak** (`shared/ammonia.ts`): 1 µg/m³ bij minstens 20 soorten korstmos en mos, en minstens 20%
  van de wilde plantachtige soorten in de laatste 10 jaar; anders 3. Drie aanvragen per plek, 30 dagen bewaard.
  - Korstmossen zijn geen taxon: de klassen Lecanoromycetes, Arthoniomycetes, Lichinomycetes en Coniocybomycetes en
    de orde Verrucariales.
  - Mossen: Bryophyta, Marchantiophyta en Anthocerotophyta.
- De score, de grafieklijn en de tegels gebruiken die grens (`references` in `health()`, `useGuideline`). Lucht
  rekent pas als de soorten er zijn; lukt dat niet, dan geldt 3.
- Het tabblad Soorten noemt de grens en waarom. Elke soort krijgt de grens die hij meebrengt: korstmos en mos 1,
  andere planten 3, dieren geen. Een nieuwe groep "Korstmossen en mossen".

## Gevolgen

- Heide, duin en ander korstmosrijk terrein krijgt 1 µg/m³ en dus een lagere luchtscore. Dierentuin, botanische tuin,
  kinderboerderij, stad en landbouwgebied houden 3.
- De regel hangt af van hoeveel er gekeken wordt. Een slecht onderzocht hoogveen (De Peel: 5 mossoorten) blijft op 3.
- Soortenaantallen op de site zijn nu de echte aantallen, niet meer hoogstens 10.
