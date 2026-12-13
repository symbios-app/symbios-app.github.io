# Documentatie van Symbios

Symbios laat zien hoe het gaat met een natuurgebied: water, bodem, droogte, brandrisico, lucht en stikstof, en
welke soorten er gezien worden. Elke plek werkt even goed. Dat kan een Natura 2000-gebied zijn, een nationaal
park, een punt met een straal of een vlak dat je zelf tekent, in Nederland of ergens anders op de wereld.

Symbios toont alleen echte gegevens uit open bronnen. Wat geen bron heeft, staat er niet, of als een lege plek
met uitleg. Berekende waarden, zoals voorspellingen en teruggerekende maanden, zijn altijd als zodanig herkenbaar.

## De documenten

| Document | Voor wie | Waarover |
| --- | --- | --- |
| [Gebruik](gebruik.md) | Iedereen | Elke pagina en functie: zoeken, het dashboard, analyse, vergelijken, eigen metingen, account |
| [Gegevens](gegevens.md) | Iedereen | Alle bronnen, wat ze leveren, hoe actueel ze zijn, waar ze gelden (Nederland of de wereld) en licenties |
| [Berekeningen](berekeningen.md) | Wie wil weten hoe het werkt | Score, voorspellen, terugrekenen, brandrisico, neerslagtekort, afwijkingen, verbanden, de uitleg bij vergelijken |
| [Ontwikkelen](ontwikkelen.md) | Ontwikkelaars | Architectuur, mappen, commando's, controles, budgetbewaking, Supabase, uitrol |
| [API en links](api.md) | Ontwikkelaars en gevorderden | De Worker-API en de adressen (URL's) van de site, zodat je elke weergave kunt delen of maken |
| [Changelogs](../../changelogs.nl.md) | Iedereen | Wat er per versie is veranderd en, vanaf V3.5, wie erom vroeg |

Deze documentatie staat ook op de site, onder `/documentatie`, en is er in het Nederlands en in het Engels. De
Engelse versie staat in `docs/en/`.

## In het kort

- **Zoeken en kiezen:** zoek een natuurgebied, plaats of adres (wereldwijd), klik op de kaart of teken een vlak.
- **Dashboard per plek:** een toestandsscore van 0 tot 100, tegels met de nieuwste waarden, grafieken per thema,
  een omgevingskaart, de soorten die er gezien zijn, en een rapport om af te drukken.
- **Analyse:** voorspellen tot twee jaar vooruit met een eerlijke toets, afwijkingen vinden, verbanden tussen
  meetwaarden zoeken, en eigen metingen (bijvoorbeeld pH) voorspellen.
- **Vergelijken:** twee of drie plekken, of twee jaren van dezelfde plek, met een uitleg van wat het verschil
  betekent.
- **Eigen gegevens:** een volglijst, waarschuwingsgrenzen, maatregelen en eigen metingen (CSV). Zonder account in
  je browser; met een account ook gedeeld met een groep.

## Belangrijke keuzes

De achtergrond van keuzes staat in `docs/decisions/` (in het Nederlands), bijvoorbeeld
`003-platform.md` (de opbouw), `004-echte-data.md` (alleen echte gegevens), `008-voorspellen.md`,
`009-meer-reeksen-en-terugrekenen.md` en `010-wereldwijd-en-vergelijken.md`.
