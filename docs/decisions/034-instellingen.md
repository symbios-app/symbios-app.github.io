# 034 – Meer instellingen

**Context.** De gebruiker wil meer instellingen: kleine dingen die gewone bezoekers verwarren, maar die je moet kunnen
aanzetten (as vanaf 0, technische details), grondwater onder maaiveld of ten opzichte van zeeniveau, eenheden, kaart en
leesbaarheid. Daarna (deel b) de score: luchtgrenzen en gewichten per thema.

**Besluit (deel a, weergave).** Alles in de bestaande standaardkeuzes (`Defaults` in `src/data/local.ts`, met `ALLOWED` en
`cleanDefaults`), dus in de eigen browser. De pagina Instellingen kent groepen: Taal en weergave, Grafieken, Eenheden,
Kaarten, Leesbaarheid en Geavanceerd.

- **Grafieken:** waardeas vanaf 0 of rond de waarden (`TimeChart`; temperatuur, pH en NAP volgen altijd de waarden);
  weersverwachting, meetstation, advieswaarden en maatregelen aan of uit; Eerdere jaren standaard aan (`jaren=uit` in een
  link zet het weer uit).
- **Eenheden:** °C/°F, km/u, m/s, Beaufort of mph, mm/inch. De omrekeningen staan in `shared/units.ts` (met tests); de
  weergave gaat via `shownAs`/`formatValue`/`unitText` in `src/charts/format.ts`, zodat getal en eenheid altijd samen
  omgerekend worden. `TimeChart` en `Scatter` rekenen eerst de punten om (ronde getallen op de as). Een verschil rekent
  alleen de schaal om (+2 °C = +3,6 °F); een verschil in Beaufort bestaat niet en staat in m/s. Eigen grenzen worden in
  de gekozen eenheid ingevuld en metrisch bewaard. De score en CSV-downloads blijven metrisch (eenheid in de kop).
- **Grondwater t.o.v. NAP:** alleen voor BRO-putten, want alleen de BRO geeft de maaiveldhoogte (`Series.ground`);
  stand = maaiveld − diepte, dus precies de gemeten NAP-stand. Hub'Eau geeft wel de hoogte van het station, maar de
  diepte daar is ten opzichte van een meetpunt dat niet altijd op het maaiveld ligt; de USGS geeft meestal geen hoogte.
  Daar blijft het de diepte, met één regel. Alleen tegel en grafiek (`useShownSeries`); de score rekent met de diepte.
- **Kaarten:** achtergrond kaart of luchtfoto: PDOK Luchtfoto in Nederland (Beeldmateriaal Nederland, CC BY 4.0), elders
  Sentinel-2 cloudless 2023 van EOX (CC BY-NC-SA 4.0, niet-commercieel, 10 m), met vermelding op de kaart. Niet bij de
  omgevingskaarten (daar ligt een gekleurd raster over). Peilbuizen, waarnemingen en brandhaarden standaard aan of uit;
  waarnemingen die uit staan worden niet opgehaald.
- **Leesbaarheid:** tekstgrootte (`data-text` op `<html>`, 112,5% of 125%; alles is in rem, dus de aanraakdoelen groeien
  mee), minder beweging (`data-motion`, los van het apparaat) en **Meer details** (standaard uit): `<Detail>` en
  `useDetails()` in `src/ui/components.tsx` verbergen waar gemeten is, de vensteruitleg, de gewichtenregel, r-waarden bij
  Vergelijken, textuurdelen, C/N-uitleg, de basis van de plantensignalen en de notities bij de omgevingskaarten.
  Meldingen die ertoe doen (niet actueel, bron uitgevallen, geen gegevens) staan er altijd. `public/theme.js` zet
  tekstgrootte en beweging al vóór het eerste beeld.

**Gevolgen.** Meer keuzes, maar elk met een gewone standaard. Wie een link deelt, deelt alleen de keuzes die in de URL
staan (periode, stap, advieswaarden, maatregelen, Eerdere jaren); eenheden en details blijven van wie kijkt.
