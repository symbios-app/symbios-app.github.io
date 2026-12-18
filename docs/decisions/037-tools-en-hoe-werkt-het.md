# 037 – Tools onder de grond, Excel-export en Hoe werkt het

## Context

- Onder de grond op de startpagina stonden uitleg, doelgroepen, bekende gebieden en de volglijst. Een gebruiker vond dat
  daar de tools moeten staan: voorspellen, exporteren naar Excel en de rest.
- De tools zaten verspreid over het dashboard (Analyse, Beheer, de kaart, het rapport); wie niet zocht, vond ze niet.
- Een export naar Excel bestond niet: alleen CSV per grafiek.
- De tekst op de voorpagina moest anders: duidelijker voor wie Symbios is.

## Besluit

- **Startpagina:** bovenaan "Voor beheerders, beleid en onderzoek" / "Weet hoe het met je natuurgebied gaat." met het
  zoekveld en "Toestand, voorspellingen en doelen van elk natuurgebied, uit open bronnen." Onder de grond per laag een
  groep tools (`TOOL_GROUPS` in `src/features/tools/tools.ts`): bekijken en vergelijken, vooruitkijken, gegevens
  gebruiken, volgen.
- **Een tool is een pagina** (`/tools/<tool>`, `ToolPage.tsx`): eerst een plek (zoeken, volglijst, bekende gebieden), dan
  naar de plek op het dashboard waar de tool zit (`target`: tabblad plus anker, bijv. `?tab=analyse#voorspelling`).
  `useHashScroll` scrollt naar het anker zodra het er is; de gegevens laden later dan de pagina. Vergelijken heeft al
  een eigen pagina en opent direct.
- **Excel-export** op de toolpagina zelf (`ExcelTool.tsx`): alle reeksen van de plek die er in de periode zijn, per dag,
  week, maand of jaar, opgeteld of gemiddeld zoals op de site (`aggregate`), nooit fijner dan de reeks zelf. Drie bladen:
  Gegevens, Toelichting (eenheid, bron, link, stap, eerste en laatste datum, aantal) en Plek. Eigen schrijver
  (`src/charts/xlsx.ts`: Office Open XML in een zip zonder compressie, ±200 regels) in plaats van een bibliotheek van
  honderden kB; tekst altijd als tekst, dus nooit als formule. Satellietgegevens niet (die laden alleen op aanvraag).
- **Hoe werkt het** (`/hoe-werkt-het`, tabblad in het menu): vier stappen, alle tools, waar de gegevens vandaan komen en
  voor wie. De bekende gebieden staan nu op Verkennen; de volglijst stond al in Mijn Symbios en staat ook bij de tools.
- **Tabbalk op de telefoon:** vijf tabbladen; de labels zijn iets kleiner (±10 pt, zoals iOS), zodat "Hoe werkt het" past.

## Gevolgen

- Een nieuwe tool krijgt een rij in `TOOLS` en `TOOL_GROUPS`, teksten in `src/i18n/tools.*.ts` en een anker op het
  dashboard. De tools van fase 10 (klimaatscenario's, soortmodellen, beleid) komen erbij zodra ze gebouwd zijn.
- De Excel-export gebruikt dezelfde reeksen als het dashboard (`useSources`) en kost dus geen extra aanroepen als de plek
  al geladen was.
