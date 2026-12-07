# 029 – Eén tijdkeuze, tegels als ingang

## Context

Een UX-onderzoek (verbeterplan van december 2026) gaf vooral dit terug:

- **Drie tijdkeuzes** die door elkaar liepen: het venster van de score, de periodebalk en een periode per grafiek.
  Daarnaast had "Zelfde periode, eerdere jaren" nog een eigen meetwaarde en venster.
- **Pagina's te lang:** op een themablad stonden alle grafieken onder elkaar.
- **Tegels deden niets.**
- **Verkennen op een telefoon:** eerst straal en knoppen, de kaart pas onderaan.
- **Vergelijken:** de keuzes voor meetwaarde en periode stonden er al voordat er iets te vergelijken was.

## Besluit

- **Eén tijdkeuze** boven de tabbladen (`periode`: dag, week, maand, jaar, 5 jaar, alles, eigen data). Die stuurt alles:
  - De toestand gaat over dezelfde dag, week, maand of jaar. Bij langer of eigen data gaat hij over het laatste jaar
    (`windowOf`).
  - Tegels, kaart en soorten volgen dezelfde periode. Bij Dag is dat alleen die dag (`periodOfTime`).
  - Grafieken volgen dezelfde periode. Bij Dag tonen ze een week (`chartRangeOf`), want één dag is één punt.
- **Eigen periode per grafiek** kan nog steeds (`tijd-<meetwaarde>`). Er staat dan **Aangepast** bij, met een knop
  terug naar de periode van bovenaan.
- **Weergave** (stap, advieswaarden, maatregelen) staat in een menu en verschijnt alleen op de thematabbladen.
- **Tegels zijn de ingang.**
  - Een tegel is een knop (`aria-pressed`). Hij kiest de ene grafiek eronder (`grafiek` in de URL).
  - Meetwaarden zonder gegevens staan als één regel met de reden, niet als leeg vlak.
- **Eerdere jaren is een schakelaar in de grafiek** (`jaren=aan`).
  - Dezelfde periode in eerdere jaren, als staafjes, hoogstens 365 dagen.
  - De toestand per jaar staat ingeklapt in de opbouw van de toestand op het overzicht.
- **Overzicht in drie blokken:** toestand met reden, thema's, wat speelt mee. Daarna kaart en een ingeklapte opbouw.
- **Instellingen:** één standaardperiode (`defaults.period`) in plaats van vier. Oude waarden worden omgezet: eerst die
  van de periodebalk, anders die van de score.
- **Verkennen:**
  - Op een telefoon komt de kaart direct onder het zoekveld, minstens de helft van het scherm.
  - De straal verschijnt pas als er een plek gekozen is.
  - Tekenen, het midden kiezen en de laag Natura 2000 staan onder **Meer opties**. Op een groot scherm staat dat open.
- **Vergelijken:** eerst de plekken, daarna meetwaarde en periode.
- **Tabbladen op een telefoon:** een vervaging en een pijl aan de kant waar meer staat.
- **Tabel en export** van een grafiek staan onder **Meer**, zodat de bediening op één regel past.

## Gevolgen

- Oude links blijven werken:
  - `score=` wordt de tijdkeuze.
  - `vgl`, `venster` en `einde` worden weggehaald.
- Een themablad laadt nog steeds alle reeksen, maar tekent er één. Dat geeft minder DOM en minder SVG.
- Tests zoeken een grafiek nu via zijn tegel.
