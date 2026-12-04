# 012 – De overgang van de vallei naar de grond

**Status:** besloten · **Datum:** 2026-12-04

## Context

De gebruiker vond de overgang op de startpagina van de vallei naar de grondlagen (011) slecht. Wat er misging:

- de afbeelding was bovenaan vastgezet (`object-position: 50% 18%`), dus de rand sneed dwars door de herten en de eland;
- bij scrollen schoof de vallei omlaag (`translateY(18vh)`), waardoor de rand nog verder door de dieren liep;
- een getekende zaagtandrand van gras lag als een strook over de illustratie, in een andere stijl;
- de wortels waren een tegel van 360 px die zichtbaar herhaalde, met daaronder regelmatige stippen;
- in donker was de grasstrook lichter dan de nachtvallei erboven, en lagen marineblauwe kaarten op bruine grond.

Ook de eerste verbetering vond de gebruiker nog lelijk: de vallei hield op bij een liniaalrechte lijn, het verloop maakte de
onderkant van de illustratie tot een modderige donkere band, en precies op die lijn hing een dichte kam van witte
haarwortels, getekend als dunne lijnen in een andere stijl dan de vlakke illustratie.

## Besluit

- **Vallei op haar voorgrond:** `object-position: 50% 100%`. Het gras, de bloemen en de dieren eindigen altijd op de
  rand; op brede schermen valt er lucht weg, en die ligt toch al achter de sluier en de tekst.
- **Een doorsnede in plaats van een rand:** de zode (`public/home/sod.svg`, 1600 × 260) ligt over de naad. Plukken gras
  in de hoekige, spitse vorm en de donkergroene kleuren van de voorgrond van de illustratie (met dezelfde fijne korrel)
  groeien tot ±120 px over de onderrand van de vallei, met hier en daar een gele schermbloem zoals in de illustratie.
  Daaronder loopt de zode van groen over in donkere humus tot een golvend bodemoppervlak met kluitjes en strooisel en een
  zachte schaduw: zo zie je de grond als een snede, niet als een strook. Alleen de onderste 54 px van de illustratie
  donkeren kort aan naar de kleur van de zode.
- **Twee helften:** de bovenste helft van de tegel (het gras) is `.hero::after`, onder de tekst en het zoekveld, zodat de
  uitklaplijst van het zoeken nooit onder het gras verdwijnt; de onderste helft is `.underground::before`, 2 px over de
  naad zodat er geen haarlijn ontstaat. Beide krijgen `--hero-art-filter`, zodat het gras 's nachts precies meekleurt
  met de vallei. `--soil-grass` is daardoor vervallen.
- **Bij scrollen:** de vallei komt iets dichterbij (`scale(1.07)`) vanaf de onderrand (`transform-origin: 50% 100%`),
  zodat de overgang op zijn plek blijft. Alleen met scroll-gestuurde animaties en zonder "minder beweging".
- **Getekende grond** (`scripts/grond-svg.mjs`, vaste toevalsreeks, naadloos herhalend): `sod.svg` (≈ 16 kB
  gecomprimeerd), `public/home/roots.svg` (1600 × 440, ≈ 29 kB gecomprimeerd) en `public/home/grain.svg` (onregelmatige
  steentjes met schaduw en korrels, per laag verschoven en anders geschaald zodat geen herhaling opvalt). De wortels zijn
  vlakken die taps toelopen, in een warme tint (`#ecd6b0`): fijne haarwortels in plukjes precies onder elke graspluk
  (zode en wortels zijn even breed en worden met `--ground` even groot geschaald) en zeven vertakte penwortels, allemaal
  vanaf het bodemoppervlak. De wortels doven naar beneden uit.
- **Kaarten in de grond:** warm papier in licht (`--soil-card #fbf6ef`, tekst 15,2 : 1, gedempt 7,0 : 1), donkere
  aarde in donker (`#2b221c`, tekst 13,3 : 1, gedempt 8,4 : 1), met een lichte bovenrand en een diepe schaduw.
- **Donker:** het gras krijgt het nachtfilter van de vallei; de wortels zijn iets stiller (`--roots-ink 0.72`).
- **Startknop op de telefoon:** onder 30 rem een ronde pijl in plaats van "Kies een plek", zodat de voorbeeldtekst in het
  zoekveld (`home.searchHint`) niet wordt afgekapt. De tekst blijft de toegankelijke naam van de knop.

## Gevolgen

- Vult 011 aan; de laagnamen blijven versiering (`aria-hidden`). Bij `forced-colors` en afdrukken vallen de zode en de
  wortels weg, net als de afbeelding.
- Ander gras, andere wortels of steentjes: pas `scripts/grond-svg.mjs` aan en draai het opnieuw; bewerk de SVG's niet
  met de hand. Kleuren van het gras komen uit de onderste 200 px van de illustratie; bij een andere afbeelding opnieuw kiezen.
