# 011 – Ontwerp in de stijl van de vallei

**Status:** besloten · **Datum:** 2026-12-04

## Context

De gebruiker wilde dat de startpagina er precies uitziet als een aangeleverde illustratie van een vallei
(lila lucht, bergen, rivier, dieren), dat de hele app in die stijl past, dat licht en donker blijven bestaan,
en dat je bij het scrollen "de grond in gaat".

## Besluit

- **Afbeelding:** `public/home/valley-{960,1448}.{webp,jpg}`, gemaakt van de aangeleverde afbeelding. De tekst,
  navigatie en het zoekveld die in de afbeelding stonden zijn weggehaald (de echte bovenbalk, slogan en het
  zoekveld liggen eroverheen). Alleen sfeer: lege `alt`.
- **Startpagina (`src/features/home/Home.tsx`):** de vallei vult het eerste scherm van rand tot rand; de bovenbalk
  is doorzichtig tot je scrolt. Slogan in hoofdletters, zoekveld als pil met de knop erin. Een "sluier" van
  lucht (`--hero-veil`) houdt de tekst leesbaar. In donker wordt de vallei nacht (`--hero-art-filter`).
  Bij scrollen zakt de vallei iets langzamer weg (scroll-gestuurde animatie, niet bij "minder beweging").
- **De grond in:** onder de vallei liggen grondlagen (`.underground`, `.stratum-*`): gras, strooisel en wortels,
  bovengrond, ondergrond, gesteente en grondwater, met steentjes, wortels, golven en een peilschaal langs de rand.
  De laagnamen zijn versiering (`aria-hidden`), geen gegevens. Kleuren in `--soil-*`; tekst op grond haalt
  ≥ 6,4 : 1 (`--on-soil`) en ≥ 4,9 : 1 (`--on-soil-muted`).
- **Hele app (`src/ui/tokens.css`):** licht = lila lucht (`--bg #ebe4ea`) met marineblauwe tekst en knoppen
  (`--primary #22254a`); donker = dezelfde vallei 's nachts (`--bg #11132a`, lila knoppen). Koppen en merknaam
  in een DIN-achtige letter (`--font-display`: DIN op Apple, Bahnschrift op Windows, anders terugval).
  Kleur per onderwerp (`--tone-*`) en statuskleuren zijn gebleven. Alle tekstparen doorgerekend: ≥ 4,5 : 1.

## Gevolgen

- Vervangt de nachtband met hoogtelijnen (007) op de startpagina; de rest van 007 (rustige vlakken, iOS-bediening)
  blijft gelden.
- Rechten op de afbeelding liggen bij de gebruiker; de compositie lijkt sterk op een bestaande illustratie
  ("Fantasy Valley"). Vervang hem door eigen of gelicentieerd werk als de site publiek gebruikt wordt.
