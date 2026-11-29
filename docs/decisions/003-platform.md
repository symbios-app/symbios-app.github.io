# 003 – Van testsite naar natuurmonitoringsplatform

## Context
De testsite wordt een publiek platform per natuurgebied. De API-testpagina moet blijven werken.

## Besluit
- Twee losse ingangen: het platform (SPA met React Router) en de API-testpagina. Zo delen ze geen CSS.
- Eerst alleen **gesimuleerde** gegevens bij echte gebiedsnamen en grenzen, overal als zodanig gemerkt.
- Echte bronnen later via de Worker en `guarded()`; dat kan pas na de budgetmigratie.
- **Leaflet** in plaats van MapLibre: al in gebruik en getest, kleiner, geen WebGL nodig.
- Geen accounts: voorkeuren, volglijst, drempels en uploads blijven in de browser.
- Eigen ontwerponderdelen en SVG-grafieken, geen UI-framework.

## Gevolgen
- Elke push naar `main` is direct zichtbaar, ook terwijl onderdelen nog in aanbouw zijn.
- `npm audit` meldt kwetsbaarheden in Vitest 3 (alleen ontwikkelgereedschap); bijwerken staat voor fase 7.
