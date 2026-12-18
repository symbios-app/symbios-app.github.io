# Berekeningen

Alle rekenwerk staat in `shared/` als pure functies met tests (Vitest). Dezelfde invoer geeft altijd dezelfde
uitkomst; er zit geen AI in de cijfers. Dit document legt per onderdeel uit wat er gebeurt en waarom.

## Dag-, week-, maand- en jaarwaarden

- Dagwaarden komen rechtstreeks uit de bron (ERA5) of uit uurwaarden (CAMS). Een dag uit uurwaarden telt alleen bij
  minstens 18 uren.
- Week-, maand- en jaarwaarden (`shared/aggregate.ts`, `shared/monthly.ts`) zijn het gemiddelde of de som:
  - een **som** bij neerslag, verdamping, neerslagoverschot en waarnemingen;
  - een **gemiddelde** bij de rest.
- Een maand telt pas als ze afgerond is en minstens 20 dagen met een waarde heeft.
- Eenheden:
  - bodemvocht komt als m³/m³ en wordt volumeprocent (×100);
  - grondwater wordt diepte onder maaiveld: bij de BRO de maaiveldhoogte min de stand ten opzichte van NAP, bij de USGS
    voet × 0,3048 (`shared/units.ts`); Hub'Eau levert de diepte al.

## Toestandsscore

`shared/score.ts`. Het is een samenvatting, geen oordeel van een ecoloog.

- **Weergave** (Instellingen): standaard de **echte waarde**. Per thema staat de meetwaarde van de maatstaf die het
  slechtst scoort, met waarmee hij vergeleken wordt (de grens of gewoonlijk); bovenaan een oordeel (goed, aandacht,
  slecht) en hoeveel maatstaven goed zijn. Wie wil, kiest een **score van 0 tot 100**. Het oordeel volgt in beide
  gevallen uit dezelfde score: 70 of meer is goed, onder 45 slecht.

### Lucht en brandrisico: tegen een advieswaarde

- **Advieswaarden:**
  - ammoniak: kritisch niveau (UNECE), voor elk venster. 1 µg/m³ waar korstmossen en mossen een belangrijk deel van de
    planten zijn, anders 3 µg/m³ (hogere planten). "Belangrijk deel": minstens 20 soorten korstmos en mos, en minstens
    20% van de wilde soorten korstmos, mos en vaatplant die de laatste 10 jaar in het gebied gezien zijn (GBIF,
    `shared/ammonia.ts`). Geijkt op 13 plekken: heide en duin 26–39%; stad, dierentuin, botanische tuin,
    kinderboerderij en landbouwgebied 6–19%. Zonder gegevens geldt 3;
  - stikstofdioxide 10 µg/m³ en PM2,5 5 µg/m³ per jaar: WHO 2021, gezondheid van mensen. Onder Instellingen → Score
    kan ook EU vanaf 2030 (Richtlijn 2024/2881: 20 en 10, per dag 50 en 25) of EU nu (Richtlijn 2008/50/EG: 40 en 25,
    geen daggrens; dan geldt de jaargrens voor elk venster) (`AIR_LIMITS`);
  - brandrisico (FWI, bij klimaat en weer) 11,2: de grens tussen laag en matig van EFFIS, voor elk venster. Twee keer
    die grens (22,4) valt vrijwel samen met de grens hoog (21,3), vier keer (44,8) met zeer hoog.
- **Score:** schone lucht 100, precies op het advies 70, twee keer het advies 45, vier keer het advies 0, daartussen
  geleidelijk.
- **Kortere vensters** (dag, week, maand) gaan voor stikstofdioxide en fijnstof tegen een grens die bij de lengte
  van het gemiddelde past.
  - De grens loopt van de WHO-daggrens (25 en 15 µg/m³) naar de jaargrens, machtsmatig geschaald:
    `grens(T) = jaar × (dag / jaar)^(ln(365/T) / ln(365))`.
  - Een week komt zo op 18,5 en 10,4 µg/m³, een maand op 14,7 en 8 µg/m³.
- **Meetstation naast het model:** gemeten stikstofdioxide, fijnstof en ammoniak bij het dichtstbijzijnde station tot
  25 km (Luchtmeetnet in Nederland, OpenAQ elders) zijn eigen maatstaven, tegen dezelfde grenzen. Alleen voor een dag,
  week of maand (het station levert vijf weken). Geen station: de maatstaf valt weg zonder melding. In "Wat speelt mee"
  één regel per stof; het model met zijn verwachting gaat voor.

### Water, bodem en klimaat: tegen eerdere jaren op dezelfde plek

- **Grondwater, bodemvocht, rivierafvoer, neerslagtekort en neerslagoverschot:** het venster gaat tegen hetzelfde venster in eerdere
  jaren. Er zijn minstens drie eerdere jaren nodig.
- **Water** bestaat uit vier maatstaven; lager is overal slechter:
  - **grondwater** uit alle peilbuizen in het gebied of hoogstens 500 m erbuiten (tot vijf, BRO, Hub'Eau of USGS). Elke
    buis gaat tegen zijn eigen eerdere jaren; de maatstaf is het gemiddelde. Zo telt het niet mee dat buizen op een
    andere hoogte of in een andere laag staan;
  - het **neerslagoverschot** (gemiddeld per dag), dat het grondwater aanvult;
  - **bodemvocht diep** (28–100 cm, ERA5): het water in de wortelzone;
  - de **rivierafvoer** (GloFAS), alleen bij een rivier vanaf 10 m³/s binnen 5 km (`shared/river.ts`).
  Het overschot en de wortelzone zijn er overal, dus water heeft overal een score, ook zonder peilbuis in de buurt.
- **Klimaat en weer** bestaat uit het neerslagtekort (groeiseizoen) en het brandrisico (het hele jaar).
- **Score:** tot een halve standaardafwijking slechter telt als 100; bij drie standaardafwijkingen is het 0.
- **Spreiding:** die van een steekproef, nooit kleiner dan een zinvolle ondergrens (grondwater 5 cm, bodemvocht 1
  procentpunt, neerslagtekort 10 mm, neerslagoverschot 0,3 mm per dag, rivierafvoer 1 m³/s).
- **Seizoen:** het neerslagtekort telt voor een dag, week of maand alleen in het groeiseizoen: april–september,
  op het zuidelijk halfrond oktober–maart.

### Samen

- **Per thema** het gemiddelde van de onderdelen: binnen een thema telt elke maatstaf even zwaar.
- **Gewichten:** lucht 35%, water 35%, bodem 15%, klimaat 15%. Onder Instellingen → Score in te stellen (0–100, alleen
  de verhouding telt; 0 = telt niet mee, ook niet voor het plafond). Bij de toestand staat dan "Eigen
  score-instellingen", in het rapport welke.
  - Ontbreekt een thema, dan tellen de andere samen voor 100%, en staat erbij wat ontbreekt.
  - "Zo is de score opgebouwd" toont per maatstaf wat hij meeweegt (`sharesOf`): het themagewicht gedeeld door het
    aantal maatstaven in dat thema. Afgerond op 0,1%, samen precies 100% (`percents`).
  - Zonder peilbuis in de buurt ontbreekt bijvoorbeeld grondwater; water telt dan met het weer en de rivier.
- **Plafond:** scoort één thema onder 45, dan is het totaal hoogstens 69 ("matig").
- **Biodiversiteit telt niet mee:** het aantal waarnemingen hangt vooral van waarnemers af.
- **Trend:** vergelijkt gelijk met gelijk, dus alleen maatstaven die nu en een jaar eerder een oordeel hebben.
- **Actualiteit** (`shared/fresh.ts`): alleen metingen van hoogstens een week oud tellen. Bij de dagscore telt de
  laatste dag. Grondwater verandert traag en peilbuismetingen komen vaak weken later binnen: daar telt een meting tot
  drie maanden oud, met de datum erbij.
- **Afstand:** alleen bronnen dichtbij genoeg tellen.
  - Een peilbuis mag hoogstens 500 m buiten het gebied staan.
  - Een modelcel moet het gebied dekken of er hoogstens één cel van af liggen.

## Neerslagtekort en neerslagoverschot

- **Neerslagoverschot** per dag: neerslag min verdamping (ET₀). Dit kan negatief zijn.
- **Neerslagtekort** (`droughtDeficit`):
  - Verdamping min neerslag, opgeteld vanaf het begin van het groeiseizoen, en nooit onder nul.
  - Buiten het groeiseizoen staat het op 0.
  - Het groeiseizoen volgt het halfrond: noordelijk 1 april – 30 september, zuidelijk 1 oktober – 31 maart.

## Vorst en droge periodes

- **Vorstdag:** de laagste temperatuur van de dag (2 m) is onder 0 °C. De tegel telt de vorstdagen in de gekozen
  periode, over de dagen met een waarde.
- **Droge dag:** minder dan 1 mm neerslag. De langste droge periode is het grootste aantal droge dagen op rij; een
  ontbrekende dag breekt de reeks.
- **Gewoonlijk:** dezelfde kalenderperiode in eerdere jaren (sinds 2016), de mediaan. Alleen jaren met minstens 90%
  van de dagen tellen mee, en er moeten er minstens drie zijn. Bij een periode langer dan een jaar staat het er niet.
- **Zonneschijn:** uren per dag uit ERA5 (Open-Meteo rekent dat uit de straling); geen meting.
- Rekenwerk in `shared/climate.ts`.

## Brandrisico (FWI)

`shared/fwi.ts`: de Canadese Fire Weather Index (Van Wagner 1987), zoals EFFIS die gebruikt.

- **Een lopend systeem:** drie vochtcodes van gisteren bepalen die van vandaag.
  - FFMC: strooisel, reageert binnen een dag.
  - DMC: humus, reageert in weken.
  - DC: diepe laag, reageert in maanden.
- **Afgeleide waarden:** daaruit volgen de verspreidingssnelheid (ISI), de brandstof (BUI) en de index (FWI).
- **Invoer:** de hoogste temperatuur, de laagste luchtvochtigheid en de hoogste wind van de dag staan voor de
  middag; de neerslag is de dagsom.
  - Daardoor ligt de index iets hoger dan de officiële waarde op 12 uur.
  - Het verloop en de klassen zijn wel bruikbaar.
- **Daglengte per breedtegraad** (zoals in het R-pakket cffdrs):
  - de standaardtabel boven 30° noord;
  - aparte tabellen voor 10–30° noord, 10–30° zuid en ten zuiden van 30° zuid;
  - een vaste waarde rond de evenaar.
- **Start:** de standaardwaarden (FFMC 85, DMC 6, DC 15). Een dag zonder volledige gegevens wordt overgeslagen.
- **Klassen** (EFFIS): zeer laag < 5,2, laag < 11,2, matig < 21,3, hoog < 38, zeer hoog < 50, daarboven extreem.

## Voorspellen

`shared/forecast.ts`, met de achtergrond in `docs/decisions/008-voorspellen.md` en `014-lopende-maand.md`. Voorspellingen
werken op afgeronde maanden; van de lopende maand tellen de dagen mee die al gemeten zijn.

### Methoden

- **Seizoen en nawerking:**
  - het gemiddelde van de kalendermaand, plus de afwijking van de laatste maand die geleidelijk uitdooft;
  - de reeks bepaalt zelf hoe lang (AR(1) op gestandaardiseerde afwijkingen);
  - bij grondwater duurt dat maanden, bij neerslag vrijwel niet.
- **Trend en seizoen:** hetzelfde, met een rechte trend.
- **Holt-Winters:** niveau, gedempte trend en seizoen die meebewegen. De instellingen worden gekozen uit 162
  combinaties.
- **Voortschrijdend gemiddelde** en **rechte lijn:** zonder seizoen, voor korte reeksen.
- **Automatisch** (standaard):
  - gaat uit van seizoen en nawerking;
  - een andere methode telt per maand vooruit alleen mee als ze bij de toets duidelijk (minstens 25%) beter was.

### De lopende maand

- **Wat:** de eerste voorspelde maand is meestal al begonnen. De dagen die er al van gemeten zijn (tot gisteren)
  tellen mee (`partialMonths` in `shared/monthly.ts`, `nowcast` in `shared/forecast.ts`).
- **Vergelijken:** die dagen worden vergeleken met dezelfde eerste dagen van die kalendermaand in eerdere jaren, en
  de vorige maand met zijn kalendermaand, beide in spreidingen.
- **Hoe zwaar:** volgt uit de reeks zelf, met kleinste kwadraten op de eerdere maanden (minstens 12). Bij grondwater
  en neerslagtekort zegt een halve maand bijna alles, bij neerslag minder.
- **Daarna:** elke methode rekent verder vanaf die schatting. De onzekerheid ervan werkt door zolang de reeks een
  geheugen heeft.
- **Som:** bij een som (neerslag, verdamping, overschot) telt de lopende maand alleen als alle dagen tot nu er zijn.
- **Toets:** op elk eerder moment telt evenveel dagen van die maand mee als nu, zodat de toets en de band kloppen.
- **Weersverwachting:** de verwachte dagen van die maand (weer tot 7, lucht tot 5 dagen) tellen ook mee voor de
  schatting (`partialAhead`). Een verwachting is geen meting: de band krijgt de gemiddelde breedte van die met en
  zonder die dagen. De toets rekent zonder, want van eerdere momenten zijn geen verwachtingen bewaard. Zie
  `docs/decisions/016-weersverwachting-in-voorspelling.md`.

### De toets

- **Opzet:** elke methode voorspelt op tot 48 eerdere momenten, met alleen de gegevens van toen, en wordt vergeleken
  met wat er daarna gemeten is.
- **Uitkomst:**
  - per maand vooruit de gemiddelde fout ("verwachte fout");
  - hoeveel beter of slechter dat is dan het gemiddelde van de kalendermaand.
- **Op 16 echte reeksen:** de fout was 18% kleiner dan met de vroegere standaard, en bij grondwater 42 tot 57%
  kleiner.
- **De lopende maand meetellen** maakte de fout in de eerste maand gemiddeld 33% kleiner, op 73 echte reeksen (KNMI
  en BRO, zie `014-lopende-maand.md`).

### De band

- **Breedte:** altijd 95%. Ze volgt uit dezelfde toets: zo breed dat 95% van de metingen erbinnen viel. In de legenda
  staat dat in gewone taal: met 95% kans valt de echte waarde binnen de band.
- **Weinig toetsparen** (minder dan 30): dan geldt de theoretische band.
- **Minimale lengte:**
  - automatisch, seizoen en nawerking, trend en seizoen: 24 maanden;
  - Holt-Winters: 36 maanden;
  - voortschrijdend gemiddelde en rechte lijn: 12 maanden.

## Eerdere maanden terugrekenen

`shared/reconstruct.ts`, met de achtergrond in `docs/decisions/009-meer-reeksen-en-terugrekenen.md`. Dit is voor
een reeks die te kort is om te voorspellen (minder dan 24 maanden), zoals eigen pH-metingen.

1. **Minstens 12 maanden met metingen** zijn nodig.
2. **Het sterkste verband zoeken** met de andere meetwaarden van weer, bodem en lucht (niet met waarnemingen of
   eigen metingen).
   - Gewone kleinste kwadraten, met hoogstens twee verklarende reeksen, elk van die maand of de maand ervoor.
   - Stap voor stap gekozen op de fout bij weglaten-en-voorspellen.
   - Een extra reeks moet die fout minstens 5% kleiner maken.
3. **De eerlijke toets:** elke maand wordt weggelaten, het hele kiezen en schatten opnieuw gedaan, en die maand
   voorspeld. Daaruit volgen de verklaarde variantie (R²), de gemiddelde fout en de spreiding.
4. **Terugrekenen** gebeurt alleen bij een R² van minstens 0,5 in die toets.
   - De eerdere maanden worden berekend, vanaf het moment dat alle verklarende reeksen er zijn.
   - Gemeten maanden blijven zoals ze zijn.
5. **Voorspellen met de aangevulde reeks:**
   - De toets van de voorspelling telt alleen echte metingen.
   - Kan de band niet op metingen geijkt worden, dan komt de fout van het verband erbij.

Zonder sterk verband berekent Symbios niets. Dat zou verzonnen zijn. Een verband is ook geen oorzaak, en geldt
alleen voor de omstandigheden in de meetperiode.

## Afwijkingen

`shared/analysis.ts`. Een maand is een afwijking als haar robuuste z-score ten opzichte van dezelfde kalendermaand
minstens 2 is.

- **In de tabel:** de afwijking in de eenheid van de meetwaarde (verschil met de mediaan van die kalendermaand) en hoe
  bijzonder de maand is (`unusualness`): vanaf 3 extreem, vanaf 2 zeer ongewoon. "Ongewoon" (onder 2) bestaat, maar
  haalt de drempel niet.

- **De maatstaf:** de mediaan en de mediane absolute afwijking. Zo rekken de uitschieters zelf de maatstaf niet op.
- **Lengte:** er zijn minstens 24 maanden nodig.

## Verbanden

- Pearson (lineair) en Spearman (rangorde) tussen twee maandreeksen.
- Optioneel met een vertraging: de tweede reeks 1 tot 6 maanden later.
- Optioneel zonder seizoen: van elke maand gaat het gemiddelde van die kalendermaand af, zodat het gedeelde seizoen
  geen schijnverband geeft.

## Bodemtextuur en C/N-verhouding

- SoilGrids levert per laag klei, silt en zand in massaprocent; die worden eerst samen op 100 % gezet.
- De textuurklasse volgt de textuurdriehoek van de USDA: twaalf klassen, van zand tot klei (`shared/soil.ts`).
- De C/N-verhouding is organische koolstof gedeeld door stikstof (beide in g/kg). Boven 25 breekt strooisel meestal traag af;
  een lage verhouding wijst op een stikstofrijke bodem.
- Allebei modelschattingen, geen metingen.

## Terrein

- Hoogte uit het Copernicus-hoogtemodel van 90 m, op een raster van hoogstens 10 × 10 punten over het gebied, nooit
  dichter dan 90 m (`shared/terrain.ts`). Hoogte, laagste en hoogste punt komen van de punten in het gebied.
- **Helling:** per punt met vier buren uit de hoogteverschillen naar oost en noord (centrale verschillen), gemiddeld.
  Alleen als de punten hoogstens 300 m uit elkaar liggen; anders zegt een helling weinig.
- **Ligging:** de kant waar de hellingen naar beneden kijken (noord, oost, zuid of west). Is meer dan de helft vlakker
  dan 2°, dan "vlak"; heeft geen kant 40 % van de hellende punten, dan "alle kanten".
- Het terrein verandert niet en telt niet mee in de score.

## Wat speelt mee

Voor elke maatstaf van de score die niet goed is, of die slechter wordt, zegt het overzicht in één zin of hij de
volgende periode waarschijnlijk verbetert, en waardoor (`shared/lagged.ts`, `shared/relations.ts`,
`shared/prospect.ts`). Bijvoorbeeld: *Verbetert waarschijnlijk komende week, omdat er meer wind verwacht wordt*, of *Zal
waarschijnlijk niet verbeteren komende week*.

- **Even ver vooruit als de score:** na een dagscore de komende dag, na een weekscore de komende week, na een maand de
  komende 30 dagen, na een jaar het komende jaar.
- **Mogelijke verbanden:** een vaste lijst uit de natuurkunde en ecologie, elk met een richting. Bijvoorbeeld:
  - neerslagoverschot, neerslag (+) en verdamping (−) → bodemvocht en grondwater (meer water = ondieper);
  - neerslagoverschot en neerslag (+) → rivierafvoer;
  - temperatuur, luchtvochtigheid en wind → verdamping;
  - hoogste temperatuur, luchtvochtigheid, wind en neerslag → brandrisico (de invoer van de FWI);
  - wind (verdunning), neerslag (uitspoeling), temperatuur en luchtvochtigheid → stikstofdioxide, fijnstof en ammoniak.
  - Neerslagtekort en -overschot worden uit neerslag en verdamping berekend: die verbanden heten *rekenregel*.
- **Gezocht op deze plek:** of een verband hier geldt, en na hoeveel tijd, volgt uit de eigen gegevens van de plek.
  Waar water slecht wordt vastgehouden, is neerslag → grondwater niet te zien en telt het niet mee.
  - Vensters van de lengte van de score (dag, week of 30 dagen), zonder seizoen: min hetzelfde venster in de andere
    jaren (minstens twee).
  - Per oorzaak en vertraging (dezelfde periode, 1 week, 2 weken of 1 maand eerder) de regressie
    *straks = c + φ·nu + b·oorzaak*, over vensters die niet overlappen (minstens 30). De eigen stand nu telt mee, zodat
    een trage maatstaf (grondwater) niet aan een oorzaak wordt toegeschreven.
  - Het verband telt als de oorzaak er duidelijk iets aan toevoegt (t ≥ 3, partiële r ≥ 0,2) in de goede richting.
    De duidelijkste vertraging wint. Bij een maandvenster alleen dezelfde maand of een maand eerder.
- **De verwachting:**
  - een eigen weersverwachting die de periode dekt (dag en week; lucht 4–5 dagen) gaat voor;
  - anders het duidelijkste verband waarvan de oorzaak in het juiste venster bekend is: gemeten, of uit de
    weersverwachting;
  - anders de maandvoorspelling (zie [Voorspellen](#voorspellen)).
  - Een jaar is te lang voor deze verbanden: dan alleen de maandvoorspelling.
  - De verwachting telt nergens mee in de score.
- **Beter of niet:** de verwachte waarde krijgt dezelfde regel als de score (de grens, of dezelfde dagen in eerdere
  jaren). Minstens 10 punten verschil of een ander oordeel (goed, aandacht, slecht) is *verbetert waarschijnlijk* of
  *wordt waarschijnlijk slechter*; via een verband moet de verandering ook minstens de helft van de gewone fout van
  het verband zijn. Anders: *zal waarschijnlijk niet verbeteren*.
- **De reden** staat er alleen bij als de oorzaak dezelfde kant op duwt als de uitkomst, met minstens een kwart van de
  gewone fout. Een oorzaak in dezelfde periode wordt vergeleken met nu, zoals in de grafiek (*er wordt meer wind verwacht*); een
  eerdere met wat gewoon is (*er viel meer neerslag dan gewoonlijk*), met de vertraging erbij.
- In de analyse staan alle verbanden in één tabel: per week, of en na hoeveel tijd ze hier te zien zijn (met de
  partiële r), en wat de oorzaak de komende week doet ten opzichte van de afgelopen week.

## De uitleg bij vergelijken

`shared/contrast.ts` en `src/features/compare/explain.ts`. Twee maandreeksen worden vergeleken op de maanden waarin
beide een waarde hebben: bij plekken minstens 12, bij twee jaren minstens 3.

### Trekken

- **Niveau:** het gemiddelde.
- **Dalen:** bij plekken het 10e percentiel (de laagste maanden zonder de uitschieters), bij twee jaren de laagste
  maand.
- **Pieken:** het 90e percentiel, of de hoogste maand.
- **Maatstaf:** elk verschil wordt gemeten aan de gewone slingering, het gemiddelde van de afstand tussen dalen en
  pieken van beide.
  - Onder 15% van de slingering heet het verschil "ongeveer gelijk".
  - Tot 40% heet het "iets".
  - Daarboven heet het "veel".
- **Timing:**
  - de kalendermaand met het hoogste gemiddelde;
  - alleen bij minstens twee jaar, en als het seizoen duidelijk is (minstens half zo groot als de slingering).
- **Samenhang:** het teken telt mee (−0,9 is sterk tegengesteld, niet "nauwelijks").
  - Over het jaar, met het seizoen: sterk vanaf 0,7, deels vanaf 0,4, tegengesteld vanaf −0,4.
  - Bij minstens twee jaar ook zonder seizoen (de afwijking van het maandgemiddelde), met de grenzen van de analyse
    (0,2, 0,4 en 0,7). Pas bij een sterke samenhang staat er "waarschijnlijk hetzelfde weer".
  - Liggen de plekken meer dan 500 km uit elkaar en hangen de afwijkingen niet samen, dan staat erbij dat dat te
    verwachten is.
- **Halfrond:** liggen beide plekken buiten de tropen (vanaf 15°) op verschillende halfronden en verschuift de piek
  minstens 4 maanden, dan heet dat "omgekeerde seizoenen", niet "later".

### Patronen

Uit dalen en pieken volgt één patroon (b tegenover a):

| Dalen | Pieken | Patroon |
| --- | --- | --- |
| gelijk | gelijk | gelijk (of hoger/lager als alleen het niveau verschilt) |
| gelijk | hoger | hogere pieken |
| gelijk | lager | lagere pieken |
| hoger | gelijk | hogere dalen |
| lager | gelijk | lagere dalen |
| hoger | hoger | over de hele linie hoger |
| lager | lager | over de hele linie lager |
| lager | hoger | sterker slingerend |
| hoger | lager | minder slingerend |

### Uitleg en waarschuwingen

- **Uitleg per soort meetwaarde.** Elk patroon heeft een eigen uitleg voor:
  - bodemwater;
  - grondwater (een diepte: hoger is dieper);
  - neerslag;
  - rivierafvoer;
  - droogte en brandrisico;
  - temperatuur;
  - lucht;
  - luchtvochtigheid;
  - zon;
  - wind;
  - groenheid;
  - waarnemingen.
- **Feit en oorzaak gescheiden.** Eerst wat de cijfers laten zien, dan "Mogelijke oorzaken: …". Wat wel vaststaat
  zeggen we stellig: bij temperatuur en zon hoeveel graden een plek dichter bij of verder van de evenaar ligt (vanaf
  3°).
- **Twee jaren van dezelfde plek:** dan is de oorzaak het weer van dat jaar.
- **Dezelfde modelcel:** liggen de middelpunten dichter bij elkaar dan een modelcel groot is (ERA5 9 km, CAMS 11 km,
  buiten Europa 45 km), dan staat erbij dat verschillen weinig zeggen.

## Omgevingskaart

- **Raster:** modelpunten rond de plek. Het raster is fijner bij inzoomen, maar nooit fijner dan het model.
- **Kleurschaal** (`fixedScale.ts`):
  - wordt bepaald uit de eerste gegevens voor een combinatie van gebied, meetwaarde, moment en modeltijd;
  - blijft daarna gelijk bij inzoomen en schuiven, en waarden erbuiten krijgen de kleur van het uiteinde;
  - een andere meetwaarde, een ander moment of nieuwere gegevens bepalen de schaal opnieuw.

## Wat de planten zeggen

- **Waarden:** Ellenberg-waarden voor Europa van Tichý e.a. (2023), CC BY 4.0: vocht (1–12), zuurgraad (1–9) en
  voedselrijkdom (1–9) per soort. Omgezet met `scripts/ellenberg.mjs` naar `public/data/ellenberg.json`.
  Onverschillige soorten (x) tellen niet mee.
- **Soorten:** de wilde vaatplanten van de laatste 10 jaar in het gebied (GBIF, op naam). Gekoppeld op geslacht en
  soort, anders via de groep (aggr.).
- **Gemiddelde:** over de soorten met een waarde, zonder weging; minstens 10 soorten.
- **Vergelijken**, in ruwe klassen (`shared/ellenberg.ts`):
  - zuurgraad met de pH van de bovenste 15 cm van de bodemkaart: planten < 2,5 / 4,5 / 6,5 / 7,5 naast pH < 4,5 /
    5,5 / 6,5 / 7,5 (sterk zuur, zuur, matig zuur, neutraal, kalkrijk);
  - vocht met de gemiddelde grondwaterstand van het laatste jaar (peilbuis dichtbij): planten < 4,5 / 6,5 / 8,5 naast
    dieper dan 1,4 / 0,8 / 0,4 m (droog, frisvochtig, vochtig, nat);
  - voedselrijkdom: alleen de planten (geen meting).
- **Past:** hoogstens één klasse verschil. Beide kanten zijn ruw: de bodemkaart is een model op 250 m, de soorten
  hangen af van wat er gemeld is.

## Hoeveel soorten

Het aantal gemelde soorten volgt de waarnemers: waar zelden iemand komt, lijkt het arm. Daarom schat Symbios hoeveel
soorten er minstens zijn, met Chao1 (`shared/richness.ts`):

- **Schatting:** gemelde soorten + (n − 1)/n · f1 · (f1 − 1) / (2 · (f2 + 1)), met n het aantal wilde waarnemingen,
  f1 de soorten die één keer en f2 de soorten die twee keer gemeld zijn (Chao 1984, met biascorrectie).
- **Melding:** is minder dan 70% van de geschatte soorten gemeld, dan staat er "Weinig waarnemingen: waarschijnlijk
  minstens … soorten" (overzicht, tegel, tabblad Soorten). In de grafiek staat de schatting als stippellijn.
- Bij minder dan twee waarnemingen geen schatting. Het blijft een ondergrens: opvallende soorten worden vaker gemeld.

## Groenheid en kroonvocht (Sentinel-2)

`shared/satellite.ts`, via de Worker (`POST /api/satellite`; zie `docs/decisions/022-satelliet.md`).

- **Indexen:** NDVI = (B8 − B4) / (B8 + B4) voor groenheid; NDMI = (B8 − B11) / (B8 + B11) voor water in bladeren en
  naalden.
- **Per pixel:** alleen begroeiing en kale grond volgens de scèneclassificatie van Sentinel-2 (SCL 4 en 5). Wolken,
  schaduw, sneeuw, water en onbekend tellen niet mee. Opnamen met meer dan 60% bewolking worden overgeslagen.
- **Per tien dagen:** de minst bewolkte opname, gemiddeld over het gebied. Telt alleen als minstens 30% van het gebied
  wolkenvrij is.
- **Per maand:** het gemiddelde van de tiendaagse waarden, gewogen naar het aantal wolkenvrije pixels. Elk stuk telt
  bij de maand van zijn midden.
- **Resolutie:** 20 m (band 11). Een groot gebied wordt grover bekeken, zodat het kader hooguit 4.096 pixels heeft (de
  Veluwe ongeveer 650 m). Voor een gemiddelde over het gebied maakt dat weinig uit.
- **Kosten:** Copernicus rekent in processing units: kader / 512², banden / 3, keer het aantal opnamen. De Worker
  reserveert vooraf een bovengrens (een opname per twee dagen): een jaar kost zo 3–4 eenheden van het dagquotum.
- **Telt niet mee in de score:** bewolking maakt de reeks onregelmatig, en een maand loopt vaak achter.

## Zoeken

- **Volgorde:** natuurgebieden eerst (Natura 2000 en nationale parken op naam, daarna de WDPA, van groot naar klein).
  Daarna plaatsen op grootte: land, provincie, gemeente, plaats, wijk, straat, adres. Binnen dezelfde grootte gaat een
  naam die precies zo heet voor, dan een die zo begint.
- **Land of provincie bovenaan:** de grootste beschermde gebieden op land in dat land (WDPA, zonder zeegebieden en
  biosfeerreservaten van UNESCO). Bij een provincie binnen haar kader.
- **Nederlandse gebieden uit de WDPA** met de naam van een Natura 2000-gebied of nationaal park openen dat gebied met
  de grens van PDOK; andere Nederlandse Natura 2000-delen vallen weg.

## Natuurtypen

- **Habitattypen:** in de habitattypenkaart heeft elk vlak een of meer types met een aandeel en een kwaliteit. Per
  type telt Symbios de oppervlakte (vlak × aandeel) per kwaliteit op. "Afwezig" (H0000) en "mogelijk aanwezig" (H9999)
  tellen niet mee. Voor de Natura 2000-gebieden staat het totaal vooraf in `public/data/habitattypen.json`
  (`scripts/habitattypen.mjs`); voor een andere plek in Nederland telt de site de vlakken die het kader raken (hoogstens
  3000).
- **Landbedekking:** de kaarttegels van ESA WorldCover (hoogstens 9, zoom tot 13, dus pixels van hoogstens ±19 m) worden
  binnen de grens geteld: elke pixel krijgt de klasse met de dichtstbijzijnde kleur van de legenda; pixels zonder
  duidelijke klasse en buiten de grens tellen niet mee. Minder dan 50 pixels: geen uitkomst.
