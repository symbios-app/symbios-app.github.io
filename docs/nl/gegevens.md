# Gegevens

Symbios gebruikt alleen open bronnen en toont alleen echte gegevens. Er worden geen waarden verzonnen of aangevuld;
waar een bron niets heeft, staat er een lege plek met uitleg. De browser haalt de gegevens rechtstreeks bij de
bronnen op (zie `docs/decisions/004-echte-data.md`) en bewaart de antwoorden in de browser (IndexedDB), zodat
dezelfde vraag niet steeds opnieuw gesteld wordt. Bronnen met een sleutel (Copernicus Sentinel-2) lopen via onze eigen
Worker, die de antwoorden ook bewaart en de kosten bewaakt.

## Bronnen

| Bron | Wat Symbios eruit haalt | Waar | Vanaf | Resolutie | Licentie |
| --- | --- | --- | --- | --- | --- |
| Open-Meteo, ERA5(-Land) | Dagwaarden van weer, bodemtemperatuur en bodemvocht | Wereld | 2016 | ±9 km | CC BY 4.0 |
| Open-Meteo, CAMS Europa | Ammoniak, stikstofdioxide, fijnstof (PM2,5) | Europa | 2022 | ±11 km | CC BY 4.0 |
| Open-Meteo, CAMS wereld | Stikstofdioxide, fijnstof (PM2,5) | Buiten Europa | medio 2022 | ±45 km | CC BY 4.0 |
| RIVM Luchtmeetnet | Gemeten stikstofdioxide, fijnstof (PM2,5) en ammoniak bij het dichtstbijzijnde achtergrondstation | Nederland | laatste 5 weken | station | Open data, met bronvermelding |
| BRO grondwatermonitoring | Grondwaterstanden per peilbuis | Nederland | per buis | punt | Publiek domein |
| Hub'Eau (BRGM, ADES) | Grondwaterstanden per peilbuis, als diepte onder maaiveld | Frankrijk, ook overzee | per buis | punt | Licence Ouverte 2.0 |
| USGS Water Data | Daggemiddelde grondwaterstand per put (voet onder maaiveld, omgerekend naar meter) | VS | per put | punt | Publiek domein |
| Open-Meteo, GloFAS v4 | Rivierafvoer per dag en een week vooruit | Wereld | 2016 | 5 km | CC BY 4.0 |
| Rijkswaterstaat (via de Worker) | Laatste meting van watertemperatuur, waterstand (t.o.v. NAP) en troebelheid bij het dichtstbijzijnde meetpunt | Nederland, grote wateren | laatste week | meetpunt | Geen beperkingen |
| GBIF | Soortwaarnemingen (onder meer Waarneming.nl) | Wereld | 2016 | punt | CC0, CC BY of CC BY-NC per dataset |
| Copernicus Sentinel-2 L2A (via de Worker) | Groenheid (NDVI) en kroonvocht (NDMI), gemiddeld over het gebied | Wereld | 2017 | 20 m, grote gebieden grover | Vrij gebruik met bronvermelding |
| Tichý e.a. 2023 (Zenodo) | Ellenberg-waarden per plantensoort | Europa | – | soort | CC BY 4.0 |
| ISRIC SoilGrids | pH, CEC, organische koolstof, stikstof, textuur, dichtheid, grind (zes lagen tot 2 m) | Wereld | vast | 250 m | CC BY 4.0 |
| PDOK | Grenzen van Natura 2000 en nationale parken, zoeken, achtergrondkaart | Nederland | – | – | CC0 / CC BY |
| BRO Bodemkaart (PDOK) | Kaartlaag bodemtype; klik voor de naam | Nederland | actuele versie | 1:50.000 | CC0 |
| BIJ12 Habitattypenkaarten (NDVH) | Natuurtypen (oppervlakte en kwaliteit per habitattype) en kaartlaag habitattypen; klik voor type, aandeel en jaar | Natura 2000 in Nederland | laatste kartering | vlak | Publiek domein |
| BIJ12 Natuurnetwerk Nederland | Kaartlaag met de begrenzing; klik voor de verordening | Nederland | actueel | vlak | Publiek domein |
| ESA WorldCover (Terrascope) | Landbedekking binnen de grens (natuurtypen) en kaartlaag landbedekking (elf klassen) | Wereld | 2021 | 10 m | CC BY 4.0 |
| Global Forest Watch (Hansen/UMD, v1.11) | Kaartlaag boomkroonverlies | Wereld | 2001–2023 | 30 m | CC BY 4.0 |
| Copernicus DEM GLO-90 (Open-Meteo) | Hoogte, helling en ligging (tabblad Bodem) | Wereld | vast | 90 m | Vrij gebruik met bronvermelding |
| OpenAQ (via de Worker) | Gemeten stikstofdioxide en fijnstof (PM2,5) bij het dichtstbijzijnde referentiestation | Wereld, buiten Nederland | laatste 5 weken | station | Per meetnet; OpenAQ en het meetnet vermelden |
| NASA FIRMS, VIIRS NOAA-20/21 (via de Worker) | Actieve branden in of tot 1 km om het gebied | Wereld | laatste 10 dagen | 375 m | NASA, vrij met bronvermelding |
| RVO Basisregistratie Gewaspercelen (PDOK) | Kaartlaag landbouwpercelen; klik voor gewas en jaar | Nederland | dit jaar | perceel | Publiek domein |
| RIVM Grootschalige stikstofdepositie | Kaartlaag totale stikstofdepositie; klik voor de waarde (mol N/ha per jaar) | Nederland | 2025 | 1 km | Geen beperkingen |
| OpenStreetMap en Photon | Achtergrondkaart en zoeken buiten Nederland | Wereld | – | – | ODbL |
| Protected Planet (WDPA, UNEP-WCMC en IUCN) | Beschermde gebieden: kaartlaag, gebieden op een punt, grenzen, zoeken op naam, de grootste per land en in beeld | Wereld | maandelijkse uitgave | gebied | Niet-commercieel, met bronvermelding |

Bij elke grafiek staat de bron met wat voor gegevens het zijn ("Bron: metingen – BRO", "Bron: waarnemingen – GBIF",
"Bron: model – Open-Meteo") en tot welke dag de gegevens lopen. Intern draagt elk datapunt een betrouwbaarheidsniveau:

- **1:** meting op de plek;
- **2:** meting dichtbij of een samengestelde bron;
- **3:** modelwaarde.

## Meetwaarden

| Meetwaarde | Eenheid | Bron | Hoe |
| --- | --- | --- | --- |
| Grondwaterstand | m onder maaiveld | BRO, Hub'Eau, USGS | BRO: maaiveldhoogte min de stand ten opzichte van NAP; Hub'Eau: zoals geleverd; USGS: voet × 0,3048 |
| Rivierafvoer | m³/s | GloFAS | De cel met de grootste afvoer binnen 5 km, alleen vanaf 10 m³/s |
| Neerslagoverschot | mm | ERA5 | Neerslag min verdamping (ET₀), per dag |
| Bodemvocht | % | ERA5 | Volumeprocent water in 0–7 cm |
| Bodemvocht diep | % | ERA5 | Volumeprocent water in 28–100 cm (alleen archief) |
| Bodemtemperatuur | °C | ERA5 | 0–7 cm, daggemiddelde |
| Luchttemperatuur | °C | ERA5 | 2 m, daggemiddelde |
| Hoogste temperatuur | °C | ERA5 | 2 m, dagmaximum |
| Laagste temperatuur | °C | ERA5 | 2 m, dagminimum (eigen aanvraag, alleen op Klimaat en weer) |
| Neerslag | mm | ERA5 | Dagsom |
| Verdamping | mm | ERA5 | Referentie-gewasverdamping (FAO ET₀), dagsom |
| Neerslagtekort | mm | Berekend | Verdamping min neerslag, opgeteld over het groeiseizoen |
| Luchtvochtigheid | % | ERA5 | 2 m, daggemiddelde |
| Wind | km/u | ERA5 | 10 m, hoogste uurwaarde van de dag |
| Zonneschijn | uur | ERA5 | Uren zon per dag, uit de straling (idem) |
| Brandrisico (FWI) | index | Berekend | Canadese Fire Weather Index uit het weer |
| Ammoniak | µg/m³ | CAMS | Daggemiddelde van uurwaarden (minstens 18 uur) |
| Stikstofdioxide | µg/m³ | CAMS | Idem |
| Fijnstof (PM2,5) | µg/m³ | CAMS | Idem |
| Waarnemingen | aantal | GBIF | Per maand in het gebied |
| Soorten | aantal | GBIF | Per jaar in het gebied |
| Groenheid (NDVI) | index (−1 tot 1) | Sentinel-2 | (B8 − B4) / (B8 + B4), maandgemiddelde over de wolkenvrije pixels |
| Kroonvocht (NDMI) | index (−1 tot 1) | Sentinel-2 | (B8 − B11) / (B8 + B11), idem |

GBIF: alleen wilde waarnemingen. Levende collecties (dierentuin, botanische tuin) en fossielen vallen weg
(`basisOfRecord`); wat gehouden, gekweekt, beheerd of uitgezet is (`degreeOfEstablishment`) wordt apart geteld en
afgetrokken. Soorten worden per 1.000 opgehaald (`facetOffset`): GBIF geeft er niet meer per aanvraag.

Hoe het neerslagtekort, het brandrisico en de satellietwaarden berekend worden, staat in [Berekeningen](berekeningen.md).

## Waar de waarden vandaan komen

- **Modelwaarden** (ERA5, CAMS):
  - Gemeten op het middelpunt van het gebied.
  - Grote gebieden krijgen tot vier modelpunten, verspreid over het gebied, die per dag gemiddeld worden.
  - Bij elke reeks staat hoe ver het modelpunt van het gebied ligt.
- **Peilbuizen:**
  - Eerst de buizen in het gebied, anders die tot ongeveer 3 km eromheen.
  - Voor de score telt alleen een buis in het gebied of hoogstens 500 m erbuiten.
  - Buizen met een recente meting gaan voor.
- **Soorten:** waarnemingen binnen de grens van het gebied (een vereenvoudigde vorm).
- **Meetstations lucht** (Luchtmeetnet in Nederland, OpenAQ elders):
  - Per stof het dichtstbijzijnde achtergrondstation tot 25 km buiten het gebied: landelijk, anders stedelijk.
    Verkeers- en industriestations en gemengde stations (havens, industrieterreinen) tellen niet mee. Bij OpenAQ alleen
    referentiestations (geen goedkope sensoren) die de laatste twee weken iets meldden.
  - Daggemiddelde over de plaatselijke dag, alleen met minstens 18 uurwaarden (OpenAQ: 75% van de uren).
  - Een tweede lijn naast het model in de grafieken van Lucht, per dag of week, en een eigen maatstaf in de score voor
    een dag, week of maand (zie Berekeningen).
- **Brandhaarden** (NASA FIRMS): detecties van VIIRS op NOAA-20 en NOAA-21 met betrouwbaarheid nominaal of hoog, in of
  tot 1 km om het gebied. Alleen op de gebiedskaart, niet in de score. Alleen voor gebieden tot 3° per zijde.

- **Oppervlaktewater** (Rijkswaterstaat):
  - Per grootheid het dichtstbijzijnde meetpunt tot 10 km buiten het gebied, uit een vaste lijst van meetpunten die
    nog meten (`public/data/rws-meetpunten.json`, gemaakt met `scripts/rws-meetpunten.mjs`).
  - Alleen de laatste meting, op het tabblad Water. Meet een meetpunt op meer diepten, dan de ondiepste.
  - Geen reeks en niet in de score: de meetpunten liggen in de grote rivieren, meren en de zee, niet in vennen en beken.

## Hoe actueel

- **Het weerarchief (ERA5)** loopt ongeveer vijf dagen achter.
  - De laatste dagen komen uit de verwachting van Open-Meteo en heten *voorlopig*.
  - Dezelfde aanvraag levert de verwachting voor de komende 7 dagen. Die staat los van de metingen en telt niet mee
    voor de score. Je ziet haar als stippellijn in de grafieken; verder gebruikt bij "Wat speelt mee" en bij het
    voorspellen van de lopende maand.
  - Bodemvocht diep komt alleen uit het archief.
- **Luchtkwaliteit** loopt tot gisteren. Dezelfde aanvraag levert de verwachting van CAMS voor de komende 4–5 dagen
  (ammoniak 4, stikstofdioxide en fijnstof 5), op dezelfde manier apart gehouden.
- **Peilbuizen** worden soms met de hand gemeten. Sommige reeksen lopen maanden achter en tellen dan niet mee voor de
  score, maar staan wel in de grafiek.
- **Satelliet** (Sentinel-2): een opname per 2–3 dagen, maar bij bewolking geen waarde. Per maand; de lopende maand
  vult zich nog. Laadt pas op de tabbladen Biodiversiteit en Analyse.
- **Meetstations** (Luchtmeetnet, OpenAQ): elk uur bijgewerkt; de laatste dagen kunnen nog worden gecorrigeerd.
- **Brandhaarden** (FIRMS): enkele uren na een passage, rond 13:30 en 01:30 plaatselijke tijd.
- **Oppervlaktewater** (Rijkswaterstaat): elke 10 minuten gemeten, nog niet gecontroleerd. Alleen een meting van
  hoogstens een week oud wordt getoond. Laadt pas op het tabblad Water.
- **Actueel** betekent in Symbios: hoogstens een week oud. Oudere waarden staan in grafieken, maar tellen niet
  voor tegels, score en waarschuwingen.

Tijden: dagwaarden gelden in de tijdzone van de plek zelf (in Nederland Europe/Amsterdam, in Manhattan
America/New_York).

## Hoe lang antwoorden bewaard blijven

| Gegevens | Bewaard |
| --- | --- |
| Weer en bodem (ERA5): de laatste 3–4 maanden / eerdere stukken | 12 uur / 180 dagen |
| Vorst en zon (ERA5), op dezelfde manier | 12 uur / 180 dagen |
| Luchtkwaliteit | 1 dag |
| Omgevingskaart nu / een dag in het verleden | 30 minuten / 30 dagen |
| Peilbuizen in een gebied / reeks van een buis die nog meet / die al een week niets meldt | 7 dagen / 1 dag / 30 dagen (opnieuw zodra de putlijst een nieuwere meting noemt) |
| Waarnemingen en soorten per jaar: lopend jaar / vorig jaar / eerdere jaren | 6 uur / 7 dagen / 60 dagen |
| Soorten (lijst, kaart) / soortnamen | 6 tot 12 uur / 90 dagen |
| Bodemkaart (SoilGrids) | 180 dagen |
| Satelliet (Sentinel-2), lopend jaar / eerdere jaren | 1 dag / 90 dagen (in de Worker 180 dagen) |
| Meetstations (Luchtmeetnet), lopende week / eerdere weken | 1 uur / 30 dagen |
| Meetstations (OpenAQ), stations / dagwaarden | 7 dagen / 1 uur (in de Worker ook) |
| Brandhaarden (FIRMS) | 30 minuten (in de Worker: lopende vijf dagen 30 minuten, de vijf daarvoor 2 dagen) |
| Oppervlaktewater (Rijkswaterstaat) | 1 uur (in de Worker ook 1 uur) |
| Grenzen van gebieden | 30 dagen |
| Zoekresultaten | 7 dagen |
| Klik op een kaartlaag | 1 uur |

Per bron houdt de browser afstand tussen aanvragen en doet hij er maar een paar tegelijk. Bij een storing (5xx) wacht
hij even en probeert hij het opnieuw. Bij te veel aanvragen (429) wacht de hele rij van die bron (zo lang als de bron
vraagt), en daarna gaat die bron voor de rest van het bezoek één tegelijk met minstens 2 seconden ertussen. GBIF noemt
geen vaste grens: bij drukte weigert het al na een stuk of acht snelle aanvragen. Daarom haalt één aanvraag per jaar
zowel de waarnemingen per maand als de soorten op. Een antwoord dat halverwege afbreekt, vraagt hij
één keer opnieuw. Valt een bron uit, dan meldt het dashboard dat apart, en werkt de rest gewoon.

Open-Meteo telt een aanvraag over lange tijd als meerdere aanroepen: elke twee weken per modelpunt telt als één. De
reeks sinds 2016 kost zo ongeveer 285 aanroepen per punt, en een groot gebied met vier punten ongeveer 1.140. De
gratis grens is 600 per minuut, 5.000 per uur en 10.000 per dag. Daarom vraagt Symbios het archief in stukken: ERA5 is
na ongeveer drie maanden definitief, dus alles daarvoor blijft een half jaar bewaard. Dat zijn twee aanvragen: alle
volle jaren sinds 2016 samen, en het lopende jaar tot het definitieve deel. Eén lange aanvraag duurt een paar seconden,
elf losse jaren samen een halve minuut; het aantal aanroepen is gelijk. Alleen de laatste 3–4 maanden (7 à 9
aanroepen per punt) worden elke dag opnieuw gevraagd.

Wat de score nodig heeft gaat voor in de rij van een bron: bij GBIF eerst de waarnemingen en soorten per jaar, daarna
de losse waarnemingen voor de kaart en de seizoenen. Een jaar met meer dan 1000 soorten vraagt alleen de pagina's
vanaf 1000 erbij.

## Nederland en de rest van de wereld

| | Nederland | Europa | Rest van de wereld |
| --- | --- | --- | --- |
| Weer, bodem, brandrisico | ja | ja | ja |
| Stikstofdioxide, fijnstof | ja (11 km) | ja (11 km) | ja (45 km, vanaf medio 2022) |
| Ammoniak | ja | ja | nee |
| Grondwater | ja (BRO) | Frankrijk (Hub'Eau) | VS (USGS) |
| Rivierafvoer (GloFAS) | ja | ja | ja |
| Meetstations lucht | ja (Luchtmeetnet) | ja (OpenAQ, waar meetnetten delen) | ja (OpenAQ, waar meetnetten delen) |
| Brandhaarden (FIRMS) | ja | ja | ja |
| Oppervlaktewater | ja (Rijkswaterstaat, grote wateren) | nee | nee |
| Soorten (GBIF) | ja | ja | ja |
| Groenheid en kroonvocht (Sentinel-2) | ja | ja | ja |
| Bodemkaart (SoilGrids) | ja | ja | ja |
| Natura 2000-grenzen en nationale parken | ja (PDOK) | ja (WDPA) | ja (WDPA) |
| Kaartlagen bodemkaart, habitattypen, natuurnetwerk, landbouwpercelen, stikstofdepositie | ja | nee | nee |
| Kaartlaag landbedekking (WorldCover) | ja | ja | ja |
| Kaartlagen beschermde gebieden (WDPA) en boomkroonverlies | ja | ja | ja |
| Hoogte, helling en ligging | ja | ja | ja |
| Zoeken op adres | PDOK | Photon | Photon |
| Achtergrondkaart | PDOK | OpenStreetMap | OpenStreetMap |

Buiten Nederland vraagt Symbios de Nederlandse bronnen (BRO, PDOK-grenzen) niet op, en buiten Frankrijk en de VS ook
Hub'Eau en de USGS niet, omdat ze daar niets hebben.

## Wat ontbreekt

- Chemische waterkwaliteit van oppervlaktewater (zoals nitraat, fosfaat en zuurstof), broedvogeltrends en beheerders
  per gebied: daar is nu geen geschikte open koppeling voor.
- De NDFF is niet vrij toegankelijk.
- Vegetatiehoogte, dood hout, boomsoorten als kaart, waterdiepte van vennen en beken, fosfaat in de bodem en
  recreatiedruk: geen open bron of kaartdienst. Loof/naald en boomkroonbedekking (Copernicus HRL) volgen als de
  kaartdienst van de EEA weer werkt.
- Radar-bodemvocht (Sentinel-1), satellietreeksen van vóór 2017 (Landsat), actuele branden (FIRMS) en KNMI-metingen
  op het dashboard volgen nog.
- Grondwater buiten Nederland, Frankrijk en de VS: geen open bron met diepte onder maaiveld (het Verenigd Koninkrijk
  geeft alleen standen zonder maaiveldhoogte).
- **Bodem-pH als reeks:**
  - SoilGrids geeft één schatting zonder verloop in de tijd.
  - Een pH-reeks kan alleen uit eigen metingen komen.
  - Met eigen metingen kan Symbios eerdere maanden terugrekenen (zie
    [Berekeningen](berekeningen.md#eerdere-maanden-terugrekenen)).

## Attributie

Waar licenties dat vragen, staat de bron in de interface: onder elke grafiek, in de kaart (PDOK, OpenStreetMap) en
op de pagina Bronnen. ERA5 en CAMS zijn Copernicus-gegevens; groenheid en kroonvocht bevatten aangepaste Copernicus
Sentinel-gegevens. Bij een kaartlaag staat de bron in de kaart, bij landbedekking met de vermelding die ESA WorldCover
vraagt. Open-Meteo is gratis voor niet-commercieel
gebruik. Bij beschermde gebieden uit de WDPA staan in de kaart, op het dashboard en in het rapport de bron, de maand en
het jaar van de uitgave en een link naar Protected Planet; de grenzen zijn niet te downloaden (voorwaarde van de WDPA).
