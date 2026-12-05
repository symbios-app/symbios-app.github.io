# 019 – Wat de planten zeggen (Ellenberg-waarden)

## Context

- Tweede deel van de vraag om soorten en advieswaarden te tonen (na `018-ammoniak-per-plek.md`): Ellenberg-waarden
  vergelijken met wat er gemeten is.
- Bron: Tichý e.a. (2023), *Ellenberg-type indicator values for European vascular plant species*, J. Veg. Sci. 34:
  e13168; data op Zenodo (record 7427088, versie 2.0), CC BY 4.0. Eén xlsx van 19,5 MB; het blad
  "Tab-IVs-Tichy-et-al2023" heeft 8.908 soorten, waarvan 8.499 met minstens één van de drie gebruikte waarden.
- GBIF kan per gebied op wetenschappelijke naam tellen (`facet=scientificName`), dus koppelen op naam kan zonder een
  aanvraag per soort. Dwingelderveld: 454 soorten, 395 gekoppeld (87%). De rest is vooral onverschillig (x), zoals
  kropaar en veldzuring.

## Besluit

- `scripts/ellenberg.mjs` zet het blad om naar `public/data/ellenberg.json` (278 kB, ±80 kB gezipt): per soort vocht,
  zuurgraad en voedselrijkdom. Het script pakt de xlsx uit zonder extra pakketten. Het bestand laadt pas als het
  tabblad Soorten opengaat.
- `shared/ellenberg.ts`: gemiddelde over de wilde vaatplanten van de laatste 10 jaar, zonder weging, minstens 10
  soorten. Ruwe klassen om naast de metingen te zetten:
  - zuurgraad tegen de pH van de bodemkaart (bovenste 15 cm);
  - vocht tegen de gemiddelde grondwaterstand van het laatste jaar, alleen bij een peilbuis dichtbij;
  - voedselrijkdom alleen als plantenwaarde.
  "Past" bij hoogstens één klasse verschil.
- Tabblad Soorten: een kort blok "Wat de planten zeggen" met bronvermelding. De bron staat ook op `/bronnen`.
- Telt niet mee in de toestandsscore: beide kanten zijn te ruw.

## Gevolgen

- Een extra GBIF-aanvraag per gebied (30 dagen bewaard), plus de tabel één keer per bezoek.
- Een nieuwe versie van de tabel: het script opnieuw draaien op het nieuwe bestand.
