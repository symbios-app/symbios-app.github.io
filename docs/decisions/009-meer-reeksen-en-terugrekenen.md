# 009 – Meer reeksen om te voorspellen, en eerdere maanden berekenen

## Context

De gebruiker wil bij de voorspelling uit meer meetwaarden kunnen kiezen. Waar geen data van vroeger is, moet die
berekend worden, bijvoorbeeld de pH uit neerslag en bodemwater.

## Besluit

**Meer reeksen uit dezelfde ERA5-aanvraag.**
- Open-Meteo telt tot tien dagvelden als één aanvraag; er waren er vijf.
- Erbij kwamen:
  - hoogste temperatuur;
  - laagste en gemiddelde luchtvochtigheid;
  - hoogste wind;
  - bodemvocht op 28–100 cm.
- Dat gaf de nieuwe meetwaarden hoogste temperatuur, luchtvochtigheid, wind, bodemvocht diep en verdamping (ET₀,
  die al werd opgehaald).
- De laatste dagen komen, net als eerst, uit de verwachting. Diep bodemvocht komt alleen uit het archief.
- De cache-sleutel werd `weer3:`.

**Berekend uit het weer.**
- Neerslagoverschot (neerslag min verdamping).
- Brandrisico (FWI) in `shared/fwi.ts`:
  - de Canadese Fire Weather Index (Van Wagner 1987), getoetst op de standaardwaarden;
  - de hoogste temperatuur, laagste luchtvochtigheid en hoogste wind staan voor de middag, en de neerslag is de dagsom;
  - de index ligt daardoor iets hoger dan de officiële waarde op 12 uur.

**Eigen metingen (uploads) in de Analyse-tab.**
- Ze staan in de lijsten van voorspelling en verbanden, in een eigen groep.

**Terugrekenen (`shared/reconstruct.ts`).** Dit gebeurt bij een reeks met minder dan 24 maanden.
- Er moeten minstens 12 maanden met metingen zijn.
- Symbios zoekt het sterkste verband met de andere meetwaarden:
  - gewone kleinste kwadraten;
  - hoogstens twee reeksen, die maand of de maand ervoor;
  - stap voor stap gekozen op de fout bij weglaten-en-voorspellen;
  - een extra reeks moet de fout minstens 5% kleiner maken.
- De toets is genest: per weggelaten maand wordt ook het kiezen opnieuw gedaan.
- Alleen als het verband zo minstens 50% van de schommelingen verklaart, worden eerdere maanden berekend. Ze staan
  gestippeld in de grafiek, met een band, en apart in de CSV.

**De voorspelling met berekende maanden.**
- Ze krijgt `measured` mee, zodat de toets alleen echte metingen telt.
- Ze krijgt ook de toetsfout van het verband mee (`extraSd`) voor als de band niet op metingen te ijken is.

**Geen pH-reeks zonder metingen.**
- SoilGrids geeft één schatting zonder verloop, en er is geen open reeks van pH-metingen per plek.
- Een pH per maand uit neerslag en bodemvocht zou zonder metingen om het verband te toetsen verzonnen zijn.
- Met eigen pH-metingen doet het terugrekenen precies dit, als het verband standhoudt.

## Gevolgen

- **Keuze:** de lijst gaat van 10 naar 17 meetwaarden, plus eigen metingen.
- **Dashboard:** de nieuwe meetwaarden staan ook bij hun thema (tegels, grafieken, jaarvergelijking) en kunnen een
  waarschuwingsgrens krijgen.
- **Kosten:** geen extra Open-Meteo-aanvragen, want het blijven tien velden in één aanvraag.
- **Grenzen van terugrekenen:**
  - een verband is geen oorzaak;
  - het verband geldt alleen voor de omstandigheden in de meetperiode;
  - de band van berekende maanden is de toetsfout van het verband.
