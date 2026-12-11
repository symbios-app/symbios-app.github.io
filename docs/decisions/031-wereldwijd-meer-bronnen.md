# 031 – Overal even goed: meer wereldwijde bronnen

## Context

De gebruiker wil dat elke functie overal werkt en dat de score zo veel mogelijk gegevens gebruikt, zolang hij daar
nauwkeuriger van wordt. Op Verkennen moet de kaart bij de bezoeker beginnen, en de gekleurde beschermde gebieden
moeten er overal zijn, niet alleen in Nederland. Symbios is niet-commercieel.

## Besluit

**Kaart op Verkennen (fase 1).**
- **Beginpunt:**
  - Precies als de bezoeker de site al toestemming voor de locatie gaf (`navigator.permissions`).
  - Anders ongeveer via `GET /api/plek`. De Worker leest `request.cf` van Cloudflare, rondt af op 0,1° en zet
    `Cache-Control: private, no-store`. Er gaat geen externe aanroep uit en er wordt niets bewaard.
  - Zonder plek blijft Nederland in beeld.
  - De knop **Naar mijn locatie** vraagt de precieze plek (`Permissions-Policy: geolocation=(self)`).
- **Beschermde gebieden wereldwijd: WDPA** (UNEP-WCMC en IUCN, Protected Planet), rechtstreeks van hun ArcGIS-dienst.
  Die heeft CORS en geen sleutel.
  - Kaartlaag: de gecachte tegels tot zoom 12, daarboven één `export`-afbeelding per tegel.
  - Klikken: een puntquery op laag 1. In Nederland blijven PDOK-Natura 2000 en de nationale parken de bron; WDPA-treffers
    met de aanduiding Habitat- of Vogelrichtlijn of National Park in NLD vallen dan weg.
  - Gebied: de verwijzing `wdpa~<site_id>` (soort `protected`). De grens komt als GeoJSON, met de dienst al vereenvoudigd
    naar de grootte (`maxAllowableOffset` 0,0002°–0,005°) en daarna hooguit 4000 punten. Bewaard voor 30 dagen.
- **Voorwaarden van de WDPA:**
  - alleen niet-commercieel gebruik;
  - de gegevens niet downloadbaar (geen export van de grens);
  - de bron met maand en jaar van de uitgave (uit `copyrightText` van de dienst) en een link naar protectedplanet.net,
    in de kaart, op het dashboard en in het rapport.
- De EEA-diensten voor Natura 2000 in heel Europa gaven 503, en zijn niet gebruikt.

## Gevolgen

- Een nieuwe bron in de browser: `wdpa` in `src/data/live/http.ts` (rem 300 ms, twee tegelijk) en
  `https://data-gis.unep-wcmc.org` in `connect-src`.
- Gebieden uit de WDPA zijn door landen aangeleverd en verschillen in nauwkeurigheid. Grote gebieden worden grof
  getekend.
