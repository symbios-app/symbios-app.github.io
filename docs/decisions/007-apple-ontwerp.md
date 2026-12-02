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
