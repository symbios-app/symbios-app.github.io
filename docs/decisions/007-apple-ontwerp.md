# 007 – Ontwerp zoals apple.com

**Datum:** 02-12-2026

## Context
Na de iOS-bediening (`006-ios-ontwerp.md`) wil de gebruiker dat de hele site eruitziet "alsof Apple hem
maakte, maar professioneler". Merk, toegankelijkheid (WCAG AA) en alle functies blijven.

## Besluit
- **Kleuren** (`src/ui/tokens.css`):
  - de neutrale kleuren van apple.com: #f5f5f7 als achtergrond, witte vlakken en #1d1d1f als tekst;
  - vlakken zonder rand of schaduw;
  - één tintkleur, een helderder bosgroen (#0f7b4b, 5,3 : 1 op wit). In donker is dat #3ccf7f, op zwart met
    #1d1d1f-vlakken.
  - Alle combinaties zijn doorgerekend: muted tekst op vullingen haalt geen 4,5 : 1, dus segmentknoppen en
    tabbladen gebruiken de gewone tekstkleur.
- **Letters**: Inter met optische maten (`opsz.css`, +25 kB). Grote koppen krijgen zo de strakkere
  Display-vorm; op Apple-apparaten wordt het San Francisco. Body 17 px.
- **Kop**: dun en doorschijnend, de navigatie in het midden, rechts alleen account en instellingen. Taal en
  thema staan in de nieuwe voettekst met kolommen (en in Instellingen).
- **Startpagina**:
  - een donkere band met getekende hoogtelijnen (geen gegevens) en een grote kop;
  - tegels met een pijltje, genummerde functietegels en een afsluitend blok;
  - de peilschalen zonder waarde zijn weg.
- **Gebied**:
  - een lichte kopkaart met de score in een grijs paneel, en de omtrek van het gebied als rustige lijn;
  - de tabbladen zijn een zwevende glazen pil die onder de kop blijft staan;
  - de periodebalk staat eronder, in het tabblad.
- **Knoppen**: gevulde pil voor de hoofdactie, omlijnde pil voor de rest, tekstlinks met een pijltje ("Zo
  werkt het ›").
- **Telefoon**: de tabbalk zweeft als glazen pil boven de onderrand.

## Gevolgen
- Links in lopende tekst houden een rustige onderstreping, omdat kleur alleen niet genoeg is (axe
  `link-in-text-block`).
- De browsercontrole accepteert een zwevende tabbalk (tot 48 px boven de onderrand).
- `006-ios-ontwerp.md` blijft gelden voor de bediening: segmentknop, schakelaars en reactie bij indrukken.

## Aanvulling 02-12-2026: kleur en effecten
De gebruiker vond dat er te veel kleur weg was en wilde het professioneler, met meer effecten.

- **Kleur per onderwerp** (`src/ui/tones.tsx`, tokens `--tone-*` en `--chip-*`), zoals de categorieën in Apple
  Gezondheid:
  - natuur groen, water blauw, bodem bruin, warmte oranje, droogte oker, lucht indigo;
  - de kleur volgt de meetwaarde: temperatuur is altijd oranje, neerslag altijd blauw;
  - te zien in de tegels (stip, lijntje, zweem in de hoek), de grafieken (lijn met een verloop eronder, staven),
    de pictogrammen van de thema's en de stip in de tabbladen;
  - alle kleuren halen ≥ 3 : 1 op hun ondergrond, licht en donker;
  - tekst blijft in de tekstkleuren.
- **Toestand**: het scorepaneel krijgt een balk en een gloed in de kleur van de toestand (goed, aandacht, slecht).
- **Effecten**:
  - een zachte kleurgloed bovenaan elke pagina;
  - een rijkere nachtband met een licht dat de muis volgt, en tekst die na elkaar binnenkomt;
  - glanzende hoofdknoppen;
  - een peilschaal die zich opbouwt;
  - een tabblad dat zacht binnenkomt;
  - tegels die in beeld komen bij scrollen. Dat werkt alleen met CSS-scrolltijdlijnen; zonder steun staat alles
    er gewoon.
  - Alles staat stil bij "minder beweging". Bij "meer contrast" is de kop van de nachtband effen wit.
