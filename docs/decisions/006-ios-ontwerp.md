# 006 – Ontwerp in de stijl van iOS

**Datum:** 01-12-2026

## Context
De gebruiker wil dat de app zo verzorgd aanvoelt als iOS. De merkkleuren (bosgroen, bodembruin, brem) en de
toegankelijkheid (WCAG AA, gecontroleerd met axe) moeten blijven.

## Besluit
- **Neutrale kleuren van iOS** (`src/ui/tokens.css`): gegroepeerde grijze achtergrond, witte vlakken met een
  haarlijn (`--edge`) en zachte schaduw; donker = zwart met verhoogde vlakken (#1c1c1e). Bosgroen blijft de
  tintkleur van knoppen, links en de gekozen tab.
- **Lettertype**: San Francisco op Apple-apparaten, Inter elders; de letterafstand hangt af van de grootte.
- **Materialen**: de kop, de tabbalk, uitklapmenu's en de grafiektooltip zijn doorschijnend (`backdrop-filter`).
  Het materiaal van de kop zit op `::before`, anders wordt de tabbalk (`position: fixed`) in de kop gevangen.
  Onder de kop komt pas een haarlijn als de pagina is gescrold.
- **Bediening**:
  - de segmentknop heeft een witte duim die naar de keuze schuift (`Segmented`, gemeten met `ResizeObserver`);
  - vinkjes in `.check` zijn schakelaars (de rol blijft "checkbox");
  - de tabbladen van een gebied zijn een grote segmentknop;
  - keuzelijsten hebben het iOS-pijltje.
  - Knoppen en kaarten reageren bij het indrukken (`scale(0.97)`); "optillen" bij aanwijzen alleen met een muis.
- **Telefoon** (< 62rem): de navigatie is een tabbalk onderin met vier tabbladen en pictogrammen. Developers
  staat dan onderaan de pagina, taal en thema in Instellingen.
  - `viewport-fit=cover` met ruimte voor de veilige zones;
  - 16 px in invoervelden, zodat iOS niet inzoomt;
  - geen tikflits.
- **Beweging**: kort en zonder doorschieten (`--ease`). Met "minder beweging" staat alles stil; met "minder
  doorzichtigheid" of "meer contrast" worden de materialen dicht en de randen sterker.

## Gevolgen
- De browsercontrole kijkt op de telefoon naar de tabbalk (onderin, inhoud valt er niet onder) in plaats van
  naar een menuknop.
- De gekozen segmentknop en tab onderscheiden zich door het witte vlak, vette tekst en de tekstkleur. Bij "meer
  contrast" krijgen ze ook een rand.
