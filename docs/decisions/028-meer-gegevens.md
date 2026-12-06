# 028 – Meer gegevens, alleen uit open bronnen

## Context

Er kwam een lijst met ±36 soorten gegevens waar gebruikers behoefte aan hebben: water, bodem, klimaat, vegetatie en
habitat. De eis was "bedenk geen data". Een deel zat al in Symbios. Voor de rest is gezocht naar een open bron die
vanuit de browser werkt. Wat geen bron heeft, komt er niet in.

## Besluit

**Stap 1 – kaartlagen over het leefgebied** (`src/features/map/overlays.ts`), alle vier gecontroleerd op 6-12-2026
(GetCapabilities, EPSG:3857, CORS, GetFeatureInfo als JSON):

| Laag | Bron | Waar | Klik |
| --- | --- | --- | --- |
| Bodemkaart | BRO Bodemkaart 1:50.000 (PDOK WMS `soilarea`) | NL | bodemnaam en code |
| Habitattypen | BIJ12 NDVH (`ndvh_habitat_tc_all`) | Natura 2000 in NL | type, aandeel, jaar |
| Natuurnetwerk Nederland | BIJ12 IKN (`natuur_netwerk_nederland`) | NL | verordening |
| Landbedekking | ESA WorldCover 2021 (Terrascope WMTS) | wereld | – |

- De lagen gaan **rechtstreeks** in de kaart (WMS/WMTS), zonder Worker en zonder quota.
- Er is één laag tegelijk, gekozen onder **Kaartlaag** op de gebiedskaart; de keuze staat in de URL (`kaartlaag`).
- Alleen lagen die op de plek bestaan worden aangeboden (`overlaysAt`).
- Een klik vraagt de bron om informatie over dat punt. Die gaat via de rem `kaartinfo` (`src/data/live/featureInfo.ts`)
  en wordt een uur bewaard, alleen de korte tekst. Tekst uit de bron gaat altijd door `escapeHtml()`.
- **Legenda's** zijn eigen lijsten met de kleuren van de bron:
  - de GetLegendGraphic van BIJ12 en PDOK gaf fouten of een verouderde titel;
  - de bodemkaart heeft te veel codes voor een legenda, en krijgt daarom alleen "klik op de kaart".
- **Natuurnetwerk** komt van BIJ12: de PDOK-versie is grijs op de grijze achtergrondkaart.
- **Mislukte tegels** (Terrascope gaf soms 503 "No available server") worden nog twee keer opgevraagd. Lukt het
  daarna nog niet, dan meldt de kaart dat de bron niet alle tegels levert.

**Bewust niet** (geen open bron die werkt, of geen kaartdienst):

- Copernicus HRL bladtype en boomkroonbedekking: de EEA-kaartdienst gaf 503;
- vegetatiehoogte: AHN heeft op PDOK alleen het maaiveld, geen boomtoppen; voor de ETH-boomhoogte is geen tegeldienst
  gevonden;
- waterdiepte van vennen en beken, dood hout, fosfaat in de bodem, boomsoorten als kaart en recreatiedruk;
- waterkwaliteit van de waterschappen: het Waterkwaliteitsportaal heeft alleen bulkbestanden.

## Gevolgen

- Een nieuwe kaartlaag is één regel in `OVERLAYS`, plus teksten in `src/i18n/layers.*.ts`, een bron in `SOURCES` en
  `about` (nl en en) en, als er een klik bij hoort, de host in `connect-src` (`public/_headers`).
- Tests: `tests/overlays.test.ts` (waar, klikadres, lezen) en de dashboardtest (keuze uit de URL, legenda, buiten NL).
