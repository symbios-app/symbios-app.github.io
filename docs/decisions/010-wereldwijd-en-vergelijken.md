# 010 – Wereldwijd gebruik, uitleg bij vergelijken en documentatie

## Context

De gebruiker wil:
- ook buiten Nederland kunnen kijken, bijvoorbeeld in Manhattan;
- bij Vergelijken een korte uitleg wat een verschil betekent, voor alle situaties. Een voorbeeld: bij bodemvocht
  liggen de dalen van de Veluwe en de Biesbosch gelijk, maar heeft de Biesbosch veel hogere pieken;
- documentatie voor alles, in het Nederlands en het Engels.

## Besluit

**Wereldwijd, met wat er wereldwijd is.**
- **Welke bronnen waar:**
  - Open-Meteo (ERA5, CAMS), GBIF en SoilGrids dekken de wereld.
  - BRO-peilbuizen en de PDOK-grenzen gelden alleen in Nederland. Buiten het Nederlandse kader
    (`shared/region.ts`: `NETHERLANDS`) vraagt Symbios ze niet op.
  - Het dashboard zegt dan waarom grondwater ontbreekt.
  - Ammoniak komt alleen uit CAMS Europa (kader `CAMS_EUROPE`). Daarbuiten staat er een uitleg.
  - Stikstofdioxide en fijnstof komen buiten Europa uit het wereldmodel (±45 km, vanaf medio 2022).
- **Zoeken:**
  - Photon (komoot, op OpenStreetMap), zonder sleutel en met CORS, met een rem van één aanvraag per seconde.
  - Dit valt onder de uitzondering voor open bronnen zonder sleutel in de browser (`004-echte-data.md`).
  - PDOK blijft voor Nederland; Nederlandse treffers van Photon worden overgeslagen.
  - De straal volgt uit de omvang van de plaats (de helft van de kortste zijde, 1 tot 5 km).
- **Kaart:**
  - Onder de PDOK-kaart ligt OpenStreetMap in dezelfde grijze stijl.
  - Tegels die helemaal binnen een veilige veelhoek in Nederland vallen, worden vanaf zoom 7 niet bij OpenStreetMap
    opgevraagd. Zo blijft het gebruik daar klein (het tegelbeleid van OSM).
- **Tijd en seizoen:**
  - Dagwaarden gelden in de tijdzone van de plek (`timezone=auto`).
  - Het groeiseizoen (neerslagtekort, score) is op het zuidelijk halfrond oktober tot en met maart.
- **Brandrisico:** de FWI gebruikt de daglengte bij de breedtegraad, met de tabellen van het R-pakket cffdrs.

**Uitleg bij vergelijken.**
- **Rekenwerk** (`shared/contrast.ts`, pure functies met tests):
  - Vergelijkt twee maandreeksen op hun dalen (P10, bij twee jaren de laagste maand), pieken (P90 of de hoogste
    maand), niveau, timing van de piek en samenhang (ook zonder seizoen).
  - Een verschil is "ongeveer gelijk" onder 15% van de gewone slingering, "iets" tot 40% en anders "veel".
  - Dat geeft negen patronen: gelijk, hoger, lager, hogere of lagere pieken, hogere of lagere dalen, sterker of
    minder slingerend.
- **Tekst** (`src/features/compare/explain.ts`): per patroon en per soort meetwaarde (negen soorten).
  - Er is een aparte tekst voor twee jaren van dezelfde plek.
  - De tekst waarschuwt bij dezelfde modelcel, bij modelwaarden en bij peilbuizen.
- Het blijft een uitleg van mogelijke oorzaken, geen vaststelling.

**Documentatie.**
- Markdown in `docs/nl/` en `docs/en/`, met dezelfde pagina's:
  - overzicht;
  - gebruik;
  - gegevens;
  - berekeningen;
  - ontwikkelen;
  - API en links.
- De site toont ze onder `/documentatie` in de gekozen taal.
  - Een eigen, kleine Markdown-lezer bouwt React-elementen en nooit HTML.
  - Links tussen de bestanden worden adressen op de site.
- Een test controleert dat beide talen dezelfde bestanden en hoofdstukken hebben, en dat elke link naar een
  bestaande pagina en kop gaat.

## Gevolgen

- Buiten Nederland is de score gebaseerd op lucht, bodem en klimaat; water ontbreekt (en dat staat erbij).
- Een nieuwe bron die maar in een deel van de wereld geldt, krijgt een kader in `shared/region.ts`.
- Een functie die verandert, vraagt een aanpassing in beide talen van de documentatie.
- Bij het controleren bleek dat Open-Meteo de ERA5-reeks sinds 2016 telt als ongeveer 285 aanroepen per modelpunt.
  - Een groot gebied (vier punten) kost dus ongeveer 1.140 aanroepen, boven de minuutgrens van 600.
  - Twee grote gebieden tegelijk vergelijken kan daardoor een 429 of een afgebroken antwoord geven.
  - Een afgebroken antwoord wordt nu één keer opnieuw gevraagd, en het archief krijgt 120 s.
  - Nog open: minder modelpunten voor grote gebieden, of een gedeelde cache via de Worker.
