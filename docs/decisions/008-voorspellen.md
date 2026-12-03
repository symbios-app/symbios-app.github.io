# 008 – Nauwkeuriger voorspellen

## Context

De voorspelling in de Analyse-tab (maandwaarden, `shared/forecast.ts`) had vier methoden. De standaard was
"trend en seizoen", en de toets was één keer de laatste 12 maanden weglaten. Om te zien wat echt werkt, zijn
alle methoden vergeleken op 16 echte reeksen:
- ERA5, 2016–2026, op twee plekken (Veluwe en Drenthe): temperatuur, neerslag, neerslagtekort, bodemtemperatuur
  en bodemvocht;
- CAMS, 2022–2026: NH₃, NO₂ en PM2,5;
- drie BRO-peilbuizen.

De toets was op elk van de laatste 36 maanden 1–12 maanden vooruit voorspellen. Elke methode kreeg daarbij alleen
de metingen van toen, ook voor haar eigen toets en weging. De fout staat hieronder als deel van de fout van het
gemiddelde van de kalendermaand (lager is beter).

| Methode | Gemiddeld | Slechtste reeks | Grondwater (3 putten) |
|---|---|---|---|
| Trend en seizoen (oude standaard) | 1,09 | 1,35 | 1,15 / 1,20 / 0,86 |
| Holt-Winters (oud) | 1,18 | 2,01 | – |
| Seizoen en nawerking (nieuw) | 0,90 | 1,00 | 0,67 / 0,53 / 0,42 |
| **Automatisch (nieuwe standaard)** | **0,89** | **1,00** | **0,67 / 0,52 / 0,37** |

Ook geprobeerd en slechter bevonden:
- Gelijk wegen naar de fout (1/MSE) gaf 0,91, met als slechtste 1,07.
- Steeds de beste methode uit de toets kiezen gaf 0,94, met als slechtste 1,16.
- Directe correlaties per vertraging in plaats van AR(1) gaven 0,91.

Een toets over een paar jaar is te grillig om kleine verschillen tussen methoden te vertrouwen.

## Besluit

**Nieuwe methode "Seizoen en nawerking" (`seasonalAnomaly`).**
- De basis is het gemiddelde per kalendermaand.
- De afwijking van de laatste maand, gedeeld door de spreiding van die kalendermaand, werkt door met
  factor φ^h (AR(1)). φ komt uit de reeks zelf.
- De spreiding per kalendermaand krimpt naar de gezamenlijke spreiding.
- Een maand die elk jaar precies gelijk is (zoals geen neerslagtekort in de winter) heeft geen onzekerheid.

**"Trend en seizoen"** krijgt dezelfde nawerking.

**Holt-Winters** krijgt:
- een gedempte trend;
- een start uit de eerste twee jaar.

**"Automatisch" (`auto`) is de standaard.**
- Seizoen en nawerking is de basis.
- Per maand vooruit telt trend en seizoen of Holt-Winters alleen mee als die bij de toets een minstens 25% kleinere
  kwadratische fout had. Dan weegt die methode omgekeerd evenredig met haar fout.

**Toets voor elke methode.**
- Op tot 48 eerdere momenten wordt vooruit voorspeld, alleen met de metingen van toen.
- De gemelde fout van "automatisch" gebruikt gewichten zonder het getoetste moment zelf.
- In beeld komen de gemiddelde fout, de fout per maand vooruit (tabel en CSV), en hoeveel beter of slechter dat is
  dan het gemiddelde van de kalendermaand.

**Band.**
- De breedte volgt uit dezelfde toets: zo breed dat 80% of 95% van de metingen erbinnen viel. Dat gebeurt met
  kwantielen van de gestandaardiseerde fouten.
- Bij de echte reeksen viel later 86% binnen de 80%-band en 94% binnen de 95%-band.

## Gevolgen

- De fout is gemiddeld 18% kleiner dan met de oude standaard. Voor grondwater is hij 42–57% kleiner.
- De fout is op geen enkele reeks merkbaar groter dan die van het maandgemiddelde.
- Neerslag, temperatuur en PM2,5 zijn maanden vooruit niet beter te voorspellen dan het maandgemiddelde. De site zegt
  dat er nu ook bij ("ongeveer even nauwkeurig als het gemiddelde van die kalendermaand").
- De gemelde fout is meestal iets hoger dan de fout die later echt optrad (voorzichtig). Bij grondwater is hij
  ongeveer gelijk.
- Rekenwerk: ongeveer 60 ms per voorspelling in de browser, vooral voor Holt-Winters in de toets.
- Voor nog betere voorspellingen ver vooruit zijn verwachtingen van buiten nodig, zoals de seizoensverwachting van
  ECMWF. Dat is een nieuwe bron en valt buiten dit besluit.
