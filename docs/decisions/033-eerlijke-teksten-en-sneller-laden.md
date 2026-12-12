# 033 – Teksten die klinken zoals het is, en sneller laden

## Context

Sommige teksten klonken zekerder dan de gegevens. Bij vergelijken stond bijvoorbeeld:

- "zuidelijker" als oorzaak van een warmere plek op het zuidelijk halfrond;
- "5 maanden later … demping door water" bij omgekeerde seizoenen;
- "nauwelijks samen op en neer" bij r = −0,90.

Andere teksten klonken juist vager dan nodig.

Verder duurden waarnemingen, Water, Vergelijken en Analyse lang. Gemeten op een nieuwe plek (12-12-2026):

- GBIF weigert bij drukte met 429 (`Retry-After: 3`), al na een stuk of acht snelle aanvragen.
- Elke weigering hield één plek in de rij vast, terwijl de andere plek gewoon doorvroeg en ook geweigerd werd.

## Besluit

**Teksten**

- Gemeten of berekend: stellig.
- Model of schatting: zo genoemd.
- Oorzaken die Symbios niet meet: als "Mogelijke oorzaken: …", nooit als feit na een dubbele punt.
- Een verwachting klinkt als verwachting ("omdat er meer wind verwacht wordt").
- Woorden voor sterkte volgen het getal, met het teken: −0,9 is sterk tegengesteld. In de analyse "meestal", "vaak" of
  "iets vaker", naar de sterkte.
- Bij vergelijken:
  - het halfrond: omgekeerde seizoenen, niet "later";
  - de afstand tot de evenaar als feit;
  - de samenhang over het jaar en los van het seizoen apart.

**Laden**

- **De rem** (`src/data/live/http.ts`):
  - na een 429 wacht de hele rij van die bron;
  - daarna gaat die bron één tegelijk, met minstens 2 s ertussen, voor de rest van het bezoek.
- **GBIF:** één aanvraag per jaar geeft de maandtelling én de eerste 1000 soorten. Waarnemingen en soorten zijn twee
  groepen die die aanvraag delen. De planten (grens voor ammoniak in de score) staan eerst in de rij. Bewaard:
  - het lopende jaar 6 uur;
  - vorig jaar 7 dagen;
  - eerdere jaren 60 dagen.
- **Water:** tegel en grafiek wachten alleen op de gekozen put; de score wacht ook op de andere putten. Een put die al
  een week niets meldt blijft 30 dagen bewaard, onder zijn laatste meetdatum.
- **Vergelijken:** elke plek verschijnt zodra die binnen is, met een vaste kleur per plaats in de keuze.
- **Analyse:** geen Web Worker. Het rekenwerk duurt hooguit ±130 ms per stap. Het trage was dat bij elke binnenkomende
  bron alle maandreeksen en weekafwijkingen opnieuw berekend werden; die worden nu per reeks bewaard (`WeakMap`).

## Gevolgen

- Een eerste bezoek aan een nieuwe plek hangt bij waarnemingen nog af van hoe druk GBIF is (gemeten 32–38 s). Een
  volgend bezoek vraagt alleen het lopende jaar opnieuw.
- Een nieuwe bron hoeft voor 429 niets apart te doen.
