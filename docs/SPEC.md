# Symbios – productspecificatie

> Bron van waarheid voor wat we bouwen. Technische regels en fasering staan in `CLAUDE.md`.

Satellieten, Nederlandse overheidsdata, meetstations en thuissensoren gebruiken verschillende
eenheden, resoluties en coördinatenstelsels. De Hono-backend kiest automatisch de hoogst beschikbare
resolutie per locatie en zet alles om naar één uniforme wetenschappelijke standaard.

## 1. Datalagen

Per laag: **hoogste kwaliteit (NL & Europa)** → **wereldwijde fallback** → omzetting & kwaliteitscontrole.

### 1. Bodem-pH & grondsoort
- NL/EU: PDOK / BRO Bodemkaart (1:50.000) + EU LUCAS lab-data (25–50 m)
- Fallback: ISRIC SoilGrids v2.0 (250 m)
- Eenheid: SoilGrids levert pH als integer × 10 (54 = 5.4) → delen door 10. Waarden in pH-KCl
  omrekenen naar pH-H₂O (benadering: pH-KCl + 0.6).
- 15-jarige pH-schatting: combineert huidige pH, buffercapaciteit (CEC) en 20 jaar
  stikstofdepositie om de historische pH-daling te schatten.
- Filter: thuissensoren buiten pH 2.5–9.5 krijgen status `suspect` en verschijnen niet op de kaart.

### 2. Buffercapaciteit (CEC) & koolstof
- NL/EU en fallback: ISRIC SoilGrids v2.0 (250 m, 6 dieptes 0–200 cm)
- Berekent hoe goed de bodem zich kan verdedigen tegen verzuring voordat de pH instort en
  bodemleven (zoals regenwormen) verdwijnt.

### 3. Grondwaterstand
- NL: BRO / DINOloket peilbuizen (exacte locatie, 20–50+ jaar historie, dagelijks)
- Fallback: niet beschikbaar → valt terug op radar-bodemvocht (10 m)
- Omrekenen naar meters onder maaiveld (m -mv), zodat boswachters zien of diepe boomwortels
  (bijv. Kampina, Bossche Broek) nog bij het grondwater kunnen.

### 4. Radar-bodemvocht
- Overal: Copernicus Sentinel-1 GRD (SAR, 10 m, vanaf 2014)
- Ruwe backscatter (dB) normaliseren tussen het historisch droogste en natste punt van dat perceel
  → 0–100 % relatief bodemvocht (werkt door wolken en rook).

### 5. Bodemtemperatuur
- NL/EU: Open-Meteo ERA5 & Forecast (9 km, meerdere dieptes, 1940–nu) + eigen sensoren (1 m)
- Fallback: Open-Meteo (9 km)
- Uurlijkse bodemtemperatuur (0–7 cm en dieper) in °C. Belangrijk voor schimmelgroei,
  wortelactiviteit en het uitkomen van schorskevers (letterzetter).

### 6. Kroondroogte & groenheid
- Overal: Copernicus Sentinel-2 L2A (10 m, vanaf 2015)
- Alleen gemiddelde pixelwaarden per perceel ophalen via de Copernicus Statistical API (geen beelden).
- Band 8 (NIR) en Band 11 (SWIR) → NDMI (−1.0 tot +1.0) en een 0–100 % kroonvochtscore.
- Bij bewolking: meest recente wolkenvrije waarde uit de afgelopen 15 dagen.

### 7. Langetermijn-vegetatie & hitte
- Overal: NASA / USGS Landsat 5, 7, 8 & 9 (30 m, 1984–nu)
- Vult 1984–2015 aan (vóór Sentinel-2), zodat elk perceel 15–40 jaar historie heeft
  (NDVI, NDMI, oppervlaktetemperatuur).

### 8. Weer, vocht, dauwpunt & brandindex (FWI)
- NL/EU: EFFIS (1–8 km) + Open-Meteo Forecast & ERA5 (9–11 km, elk uur, 1940–nu)
- Fallback: Open-Meteo
- Temperatuur altijd in °C (K − 273.15). Luchtvochtigheid, dauwpunt, bladnatheid, wind, neerslag.
- Brandindex: zelf de Canadese/Europese Fire Weather Index (FWI) berekenen uit temperatuur,
  luchtvochtigheid, wind en 24-uurs neerslag.

### 9. Zonnestraling & UV
- Overal: Open-Meteo Solar Radiation (9–11 km, elk uur, 1940–nu)
- Directe en diffuse straling (W/m²) en UV-index om uitdroging van de strooisellaag op open
  zandgronden te voorspellen.

### 10. Luchtkwaliteit & fijnstof (PM2.5 / PM10)
- NL: RIVM Luchtmeetnet OpenAPI + Open-Meteo Air Quality / CAMS (~11 km EU)
- Fallback: Open-Meteo Air Quality / CAMS (45 km)
- Uurlijkse PM2.5/PM10: fijnstofpieken kunnen rook van een beginnende brand eerder tonen dan satellieten.

### 11. Stikstof (NO₂ & NH₃)
- NL: RIVM Luchtmeetnet + Copernicus CAMS (~11 km EU, 2003–nu)
- Fallback: Copernicus CAMS (10–40 km, 2003–nu)
- 20+ jaar historie om pH-dalingen in natuurgebieden te onderbouwen.

### 12. Actuele brandhaarden
- Overal: NASA FIRMS VIIRS (375 m, bijna realtime, ~3 uur)
- Gebruik alleen **NOAA-20 en NOAA-21** (FIRMS-bronnen `VIIRS_NOAA20_NRT`, `VIIRS_NOAA21_NRT`).
  Niet gebruiken: Suomi NPP (niet meer beschikbaar) en MODIS Terra (stopt per 1 december 2026).
  Gevolg: geen ochtendpassage (±10:30) meer; overdag detecties rond 13:30 lokale tijd.
  NASA onderzoekt Sentinel-3 als aanvulling voor de ochtend.
- Valse-meldingenfilter: detecties met lage betrouwbaarheid boven kassen/industrie
  (gecontroleerd via ESA WorldCover 10 m) wegfilteren.

### 13. Hoogte, helling & oriëntatie
- NL/EU: AHN (0,5 m) + EU-DEM (25 m)
- Fallback: Copernicus DEM (30 m)
- Maaiveldhoogte, hellingshoek en aspect: zandkoppen en zuidhellingen drogen sneller uit →
  hogere brandgevoeligheid.

### 14. Natura 2000 & biodiversiteit
- NL/EU: PDOK Natura 2000 + EEA Natura 2000 + GBIF API (straal 5–10 km)
- Fallback: WDPA (Protected Planet) + GBIF
- RD New (EPSG:28992) bij import omzetten naar WGS84 (EPSG:4326).
- Lokale boomsoorten, schimmels en bodemdieren koppelen aan de pH- en droogteregels van dat bos.

### 15. DIY-thuissensoren
- ESP32 / Arduino / Raspberry Pi / LoRaWAN (1 m exacte GPS, live)
- Live webhooks (`POST /ingest`) voor bodem-pH, bodemvocht, bodemtemperatuur, luchttemperatuur,
  luchtvochtigheid en bladnatheid.

## 2. Kwaliteitslabels (`confidence_score`) per datapunt

- **Tier 1 (hoogst):** thuissensor < 90 dagen geleden gekalibreerd, of EU LUCAS-labmeting.
- **Tier 2 (hoog):** wolkenvrije 10 m Sentinel, PDOK 1:50.000 bodemkaart, BRO-peilbuis, of
  thuissensor met verlopen kalibratie (> 90 dagen).
- **Tier 3 (basis):** 250 m SoilGrids of 9–45 km Open-Meteo / CAMS-modeldata.

## 3. Functies in app & website

- **Natura 2000-gebieden volgen & boswachter-dashboard:** op de kaart een gebied aanklikken
  (bijv. Loonse en Drunense Duinen, Kampina, Veluwe) → ★ Gebied volgen. Tabblad "Mijn gebieden":
  stoplichtstatus (groen = stabiel, oranje = pH-/droogte-aandachtspunt, rood = hoog FWI-brandrisico),
  1-klik zoom naar de grenzen, overzicht van alle thuissensoren en peilbuizen binnen de grenzen
  (`ST_Contains`).
- **Offline bosmodus & pushmeldingen (Expo-app):** laatst bekeken gebied en sensorwaarden lokaal
  bewaren (Expo SQLite / AsyncStorage). Pushmelding (Expo Notifications) bij een FIRMS-brandmelding
  of extreme droogtesprong in een gevolgd gebied.
- **Wisselbare kaartlagen, "rustig tenzij er een probleem is":** lagen voor bodem-pH, kroonvocht,
  bodemvocht, bodemtemperatuur, grondwater, brandrisico, luchtkwaliteit/stikstof, hoogte/helling,
  biodiversiteit en thuissensoren. Gezonde percelen blijven rustig; pas bij overschrijding van een
  kritische grens voor dat bostype (of in de trendlijn) verschijnt een subtiele waarschuwingsbadge.
- **15–40-jarige trendgrafiek, voorspellingslijn & CSV/PDF-export (0 AI-tokens):** band tussen
  laagste en hoogste waarde + gemiddeldelijn, aangevuld met historische pH-schatting, en een
  gestippelde voorspelling (lineaire regressie in TypeScript) voor 1–3 jaar. Export naar CSV of PDF.
- **DIY-sensoren koppelen met kalibratiebewaking:** sensorlocatie aanmaken, persoonlijke API-sleutel,
  live metingen naar de kaart. Kalibratiedatum bijhouden, herinnering elke 90 dagen.
- **Token-zuinige, gecachete AI-ecoloog:** alle drempelbewaking is deterministische TypeScript
  (0 tokens). Pas bij "Waarom is dit een probleem?" genereert de AI een korte uitleg, opgeslagen in
  Supabase per [bostype + probleemtype], zodat 1.000 gebruikers samen 1 AI-aanroep gebruiken.

## 4. Binnen de gratis limieten blijven

- **Kaarttegels (WMS/WMTS)** voor achtergrondlagen (PDOK Bodemkaart, ISRIC pH, ESA WorldCover,
  AHN, Natura 2000-grenzen) gaan rechtstreeks van de bron naar de gebruiker – 0 calls via onze server.
- **Statistical API's** voor satellietcijfers: alleen gemiddelden per perceel, geen beelden.
- **PostGIS server-side clustering:** bij uitzoomen bundelt Supabase sensoren, peilbuizen en meldingen
  in één query (`GET /pins?bbox=...`).
- **Centrale cronjobs:** brandhaarden (FIRMS) 1× per 15 minuten centraal ophalen en opslaan.
- **Hybride cache in Supabase:**
  - Bodem-pH, CEC, hoogte/helling, Natura 2000-grenzen: permanent
  - 15–40-jarige historie (ERA5, Landsat, CAMS, BRO): 30 dagen
  - Sentinel-droogte (10 m): 24 uur per perceel
  - Actueel weer, fijnstof, FWI: 30 minuten
