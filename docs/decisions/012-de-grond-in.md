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

De doorsnede daarna was rustiger, maar nog niet af: het bodemoppervlak was op paginaschaal bijna recht, twee scherp
begrensde schaduwbanden lazen als een donkere streep, de grond werd direct onder het oppervlak bijna zwart, de haarwortels
stonden als een kam op vaste afstand en de lichte penwortels liepen dik en fel door de kop van de eerste laag.

## Besluit

- **Vallei op haar voorgrond:** `object-position: 50% 100%`. Het gras, de bloemen en de dieren eindigen altijd op de
  rand; op brede schermen valt er lucht weg, en die ligt toch al achter de sluier en de tekst.
- **Een doorsnede in plaats van een rand:** de zode (`public/home/sod.svg`, 1600 × 260) ligt over de naad. Plukken gras
  in de hoekige, spitse vorm en de donkergroene kleuren van de voorgrond van de illustratie (met dezelfde fijne korrel)
  groeien tot ±120 px over de onderrand van de vallei, met hier en daar een gele schermbloem zoals in de illustratie.
  Daaronder loopt de zode van groen over in donkere humus tot een bodemoppervlak met lange, ongelijke golven en kluitjes
  en strooisel; onder elke graspluk bolt de zode iets op, zodat de zodelaag hier dun en daar een dikke kluit is (4 tot
  ±50 px). Op de snede ligt een smalle, warme lip (licht dat op de doorgesneden grond valt) en eronder een zachte,
  alleen verticaal vervaagde schaduw (dus geen naad tussen de tegels, en nooit boven de onderrand van de vallei): zo zie
  je de grond als een snede, niet als een strook. Alleen de onderste 54 px van de illustratie donkeren kort aan naar de
  kleur van de zode. De grond direct onder het oppervlak is warm bruin (`--soil-roots` met 16 % zwart), geen zwarte plaat.
- **Twee helften:** de bovenste helft van de tegel (het gras) is `.hero::after`, onder de tekst en het zoekveld, zodat de
  uitklaplijst van het zoeken nooit onder het gras verdwijnt; de onderste helft is `.underground::before`, 2 px over de
  naad zodat er geen haarlijn ontstaat. Beide krijgen `--hero-art-filter`, zodat het gras 's nachts precies meekleurt
  met de vallei. `--soil-grass` is daardoor vervallen.
- **Bij scrollen:** diepte zoals bij een camera die zakt: de vallei zakt iets achter het gras weg en komt dichterbij
  (`translateY(5vh) scale(1.06)` vanaf de onderrand, `transform-origin: 50% 100%`), terwijl gras en grond op hun plek
  blijven. De dieren verdwijnen zo in het gras in plaats van door een rand te worden afgesneden. Alleen `transform`, alleen
  met scroll-gestuurde animaties en zonder "minder beweging".
- **Getekende grond** (`scripts/grond-svg.mjs`, vaste toevalsreeks, naadloos herhalend): `sod.svg` (≈ 17 kB
  gecomprimeerd), `public/home/roots.svg` (1600 × 440, ≈ 21 kB gecomprimeerd) en `public/home/grain.svg` (onregelmatige
  steentjes met schaduw en korrels, per laag verschoven en anders geschaald zodat geen herhaling opvalt). De wortels zijn
  vlakken die taps toelopen, in een gedempte warme tint (`#dcc29c`), als een wortelzone: fijne haarwortels vlak onder het
  oppervlak, in plukjes onder het gras (per pluk een ander aantal) en los ertussen, zodat er geen kam ontstaat (zode en
  wortels zijn even breed en worden met `--ground` even groot geschaald). Vijf dunne, stille penwortels reiken dieper.
  De wortels doven uit (masker: vol tot 22 %, daarna snel stiller), zodat ze achter de koppen en kaarten wegvallen.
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
