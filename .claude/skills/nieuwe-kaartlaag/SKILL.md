---
name: nieuwe-kaartlaag
description: Gebruik bij het toevoegen of aanpassen van een kaartlaag in Symbios (bodem-pH, kroonvocht, grondwater, brandrisico, Natura 2000, hoogte, sensoren enz.) of de lagenkiezer.
---

# Nieuwe kaartlaag toevoegen

1. **Kies het type.**
   - **Achtergrond/vlakken die als WMS/WMTS bestaan** (PDOK, ISRIC, WorldCover, AHN,
     Natura 2000): laad ze **rechtstreeks** van de bron in de kaart. Geen Worker, geen quota.
   - **Eigen data** (sensoren, peilbuizen, brandhaarden, berekende waarden): via onze API,
     bij uitzoomen geclusterd door PostGIS (`GET /api/pins?bbox=…`).
2. **Kaartbibliotheek.** Gebruik de bibliotheek die al in de code zit (kijk in `package.json`
   en bestaande kaartcode). Voeg geen tweede kaartbibliotheek toe zonder overleg.
3. **Projectie.** Vraag tegels/features op in een projectie die de kaart ondersteunt
   (meestal EPSG:3857 voor tegels, WGS84 voor GeoJSON). Geen RD New in de frontend.
4. **Lagenkiezer.** Elke laag krijgt: naam, korte uitleg (1 zin), legenda, standaard aan/uit,
   en de **bronvermelding** (verplicht bij PDOK, Copernicus, NASA, ISRIC, GBIF, Open-Meteo).
5. **"Rustig tenzij er een probleem is".** Standaard alleen achtergrond + gevolgde gebieden.
   Kleur alleen wat afwijkt; gebruik de uitkomst van de drempelregels (skill `drempelregel`).
6. **Kleuren.** Gebruik een kleurenblind-vriendelijk palet en een vaste schaal per grootheid
   (bijv. pH 3–8), zodat kaarten op verschillende dagen vergelijkbaar zijn.
7. **Prestaties.** Geen grote GeoJSON-bestanden in één keer laden: vereenvoudig geometrie
   (ST_Simplify) per zoomniveau of gebruik tegels. Laad een laag pas als hij aangezet wordt.
8. **Mobiel en offline.** Controleer de laag op een smal scherm. Onthoud aan/uit-keuzes lokaal
   (localStorage met try/catch).
9. **Testen.** Open de kaart lokaal (`npm run dev`), zet de laag aan/uit, zoom in/uit en
   controleer de netwerk-tab: geen onverwachte calls naar onze eigen API bij WMS-lagen.
