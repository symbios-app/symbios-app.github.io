# 012 – De overgang van de vallei naar de grond

**Status:** besloten · **Datum:** 2026-12-04

## Context

De gebruiker vond de overgang op de startpagina van de vallei naar de grondlagen (011) slecht. Wat er misging:

- de afbeelding was bovenaan vastgezet (`object-position: 50% 18%`), dus de rand sneed dwars door de herten en de eland;
- bij scrollen schoof de vallei omlaag (`translateY(18vh)`), waardoor de rand nog verder door de dieren liep;
- een getekende zaagtandrand van gras lag als een strook over de illustratie, in een andere stijl;
- de wortels waren een tegel van 360 px die zichtbaar herhaalde, met daaronder regelmatige stippen;
- in donker was de grasstrook lichter dan de nachtvallei erboven, en lagen marineblauwe kaarten op bruine grond.

## Besluit

- **Vallei op haar voorgrond:** `object-position: 50% 100%`. Het gras, de bloemen en de dieren eindigen altijd op de
  rand; op brede schermen valt er lucht weg, en die ligt toch al achter de sluier en de tekst.
- **Geen rand, een verloop:** `.hero::after` loopt onderaan over 6–11 rem versnellend over in `--soil-grass`; de grond
  begint in precies die kleur. De zaagtandstrook is weg.
- **Bij scrollen:** de vallei komt iets dichterbij (`scale(1.07)`) vanaf de onderrand (`transform-origin: 50% 100%`),
  zodat de overgang op zijn plek blijft. Alleen met scroll-gestuurde animaties en zonder "minder beweging".
- **Getekende grond** (`scripts/grond-svg.mjs`, vaste toevalsreeks, naadloos herhalend):
  `public/home/roots.svg` (1600 × 440, ≈ 15 kB gecomprimeerd: dichte haarwortels bovenin en zeven vertakte
  penwortels die naar beneden dunner worden) en `public/home/grain.svg` (onregelmatige steentjes met schaduw en
  korrels, per laag verschoven en anders geschaald zodat geen herhaling opvalt). De wortelmat dooft naar beneden uit.
- **Kaarten in de grond:** warm papier in licht (`--soil-card #fbf6ef`, tekst 15,2 : 1, gedempt 7,0 : 1), donkere
  aarde in donker (`#2b221c`, tekst 13,3 : 1, gedempt 8,4 : 1), met een lichte bovenrand en een diepe schaduw.
- **Donker:** `--soil-grass #121a1b` sluit aan op de nachtvallei; de wortels zijn iets stiller (`--roots-ink 0.72`).
- **Startknop op de telefoon:** onder 30 rem een ronde pijl in plaats van "Kies een plek", zodat de voorbeeldtekst in het
  zoekveld (`home.searchHint`) niet wordt afgekapt. De tekst blijft de toegankelijke naam van de knop.

## Gevolgen

- Vult 011 aan; de laagnamen blijven versiering (`aria-hidden`). Bij `forced-colors` en afdrukken vallen het verloop en
  de wortels weg, net als de afbeelding.
- Andere wortels of steentjes: pas `scripts/grond-svg.mjs` aan en draai het opnieuw; bewerk de SVG's niet met de hand.
