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

**Stap 2 – vorst, zon en droge periodes:**

- **Laagste temperatuur** (`temperature_2m_min`) en **zonneschijn** (`sunshine_duration`, omgerekend naar uren) uit ERA5.
  - Ze komen in een eigen aanvraag (`loadClimate`), met dezelfde opdeling in stukken als het weer (023).
  - Die laadt pas op het tabblad Klimaat en weer (`want.climate`): het archief tot 2016 kost per punt ±285 aanroepen
    van de daglimiet van Open-Meteo, die de gebruiker deelt.
  - Ze wachten tot het weer binnen is. Samen raakten ze bij een nieuwe plek de minuutgrens van 600 (een 429 bij de
    controle).
- Analyse en waarschuwingen laten deze twee reeksen weg (`onlyOnClimateTab`). Anders zou hun uitkomst afhangen van
  welke tab eerst open was.
- **Tegels:**
  - Vorstdagen (minimum < 0 °C) en de langste droge periode (< 1 mm op rij), over de gekozen periode;
  - met "gewoonlijk": de mediaan van dezelfde kalenderperiode in eerdere jaren (`shared/climate.ts`);
  - niet in de score.
- **Weggelaten:** straling (`shortwave_radiation_sum`) volgt bijna één op één de zonneschijn en kwam er daarom niet
  bij.

**Stap 3 – menselijke invloed**, twee lagen erbij in dezelfde keuze:

| Laag | Bron | Klik |
| --- | --- | --- |
| Landbouwpercelen | RVO BRP (PDOK WMS `BrpGewas`), publiek domein; de dienst tekent pas vanaf 1:50.000, dus `minZoom` 13 | gewas, jaar |
| Stikstofdepositie | RIVM GDN (`data.rivm.nl/geo/gcn/wms`, `depo_NTOT_2025`) | mol N/ha per jaar |

- De licentie van de RIVM-kaart staat niet op de RIVM-site. Het Nationaal Georegister ("Grootschalige stikstofdepositie
  Nederland") zegt: geen beperkingen, geen condities voor toegang en gebruik.
- De legenda van de RIVM-dienst noemt een ander jaar dan de laag; de klassen en kleuren zijn daarom overgenomen in een
  eigen legenda.
- De depositie is een kaartlaag en geen meetwaarde: hij telt niet mee in de score. De ammoniakgrens per plek (018)
  blijft zoals hij was.

**Stap 4 – oppervlaktewater (Rijkswaterstaat)**, alleen de laatste meting:

- De oude waterwebservices zijn uit (301 naar een overschakelpagina). De nieuwe DD-API 2.0
  (`ddapi20-waterwebservices.rijkswaterstaat.nl`) werkt zonder sleutel, maar:
  - kent geen CORS, dus de browser kan hem niet aanroepen;
  - de documentatie en een limiet waren op 6-12-2026 niet te vinden (404 en 403);
  - de licentie staat in het Nationaal Georegister: geen beperkingen.
- **Via de Worker:** `GET /api/water/:code` met `guarded()`, bron `rws` in `api_quota`. Geen officiële limiet, dus
  voorzichtig (met akkoord van de gebruiker): 20 per minuut, 1.000 per dag. Een uur bewaard per meetpunt.
- **Alleen de laatste meting**, geen reeks: een week aan 10-minutenwaarden is honderden kB per meetpunt, te zwaar voor
  de Worker (10 ms CPU). Een reeks zou een import met eigen opslag vragen (later, eigen besluit).
- **Meetpunten:** de catalogus (1,7 MB) zegt niet welke punten nog meten; veel reeksen stopten in de jaren '80 en '90.
  `scripts/rws-meetpunten.mjs` maakt daarom een lijst van punten met een meting in de laatste 45 dagen, met per
  grootheid het meetapparaat (379 punten). De Worker vraagt alleen die reeksen op (±10 kB) en weigert andere codes.
- **Grootheden:** watertemperatuur (117 punten), waterstand t.o.v. NAP (312) en troebelheid (7). Niet: geleidendheid
  (eenheden niet eenduidig, waarden bij zee veel te laag), saliniteit en doorzicht (één punt). Zuurstof, pH, nitraat
  en fosfaat staan niet als actuele meting in de dienst.
- **Weergave:** op het tabblad Water in Nederland een kaart Oppervlaktewater: per grootheid het dichtstbijzijnde
  meetpunt tot 10 km buiten het gebied (`shared/water.ts`), met naam, afstand en tijd. Een meting telt alleen als ze
  hoogstens een week oud is; bij meer diepten de ondiepste. Niet in de score: de punten liggen in de grote wateren.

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
- De meetpuntenlijst van Rijkswaterstaat veroudert: af en toe `node scripts/rws-meetpunten.mjs` draaien (±3 minuten).
  Tests voor het lezen staan in `shared/water.test.ts` en `worker/routes/water.test.ts` (ingekort echt antwoord).
