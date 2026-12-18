# Gebruik

Deze handleiding loopt elke pagina en functie van Symbios langs. Alle keuzes die je maakt (tabblad, periode,
meetwaarde, vergelijking) staan in het adres van de pagina. Een link kopiëren en delen geeft de ander dus precies
dezelfde weergave. Welke adressen er zijn, staat in [API en links](api.md).

## Startpagina en tools

- **Bovenaan** zoek je een plek (zie hieronder).
- **Onder de grond** staan de tools, per laag een groep:
  - *Bekijken en vergelijken:* kaartlagen, vergelijken, rapport.
  - *Vooruitkijken:* voorspellen, verbanden zoeken.
  - *Gegevens gebruiken:* exporteren naar Excel, eigen gegevens.
  - *Volgen:* volgen en waarschuwingen.
- **Een tool** (`/tools/<tool>`) vraagt eerst een plek (zoeken, je volglijst of een bekend gebied) en brengt je dan naar
  de juiste plek op het dashboard, bijvoorbeeld Analyse bij de voorspelling. Vergelijken opent meteen.
- **Exporteren naar Excel** blijft op de toolpagina:
  - kies per dag, week, maand of jaar en de periode (standaard alles sinds 2016);
  - het bestand (.xlsx) heeft drie bladen: *Gegevens* (alle reeksen naast elkaar), *Toelichting* (per reeks eenheid, bron,
    link, stap en eerste en laatste datum) en *Plek*;
  - sommen en gemiddelden zoals op de site; een maand- of jaarreeks wordt niet fijner dan hij is;
  - een bron die niet laadt, staat erbij; de rest komt gewoon in het bestand. Satellietgegevens zitten er niet in.
- **Hoe werkt het** (`/hoe-werkt-het`, een tabblad in het menu): de stappen, alle tools, waar de gegevens vandaan komen
  en voor wie Symbios is.

## Een plek kiezen

Er zijn vijf soorten plekken:

- **Natura 2000-gebied** (162 in Nederland), met de officiële grens van PDOK.
- **Nationaal park** (22 in Nederland).
- **Beschermd gebied** ergens anders op de wereld (WDPA), met zijn grens en soort bescherming (National Park, Ramsar
  Site …).
- **Plek:** een punt met een straal van 250 m tot 5 km. Dat kan overal op de wereld.
- **Eigen gebied:** een vlak dat je zelf op de kaart tekent (3 tot 100 hoeken), ook overal op de wereld.

Je kiest een plek op een van deze manieren:

- **Zoeken** (startpagina, Verkennen, Vergelijken).
  - Typ een natuurgebied, plaats, straat of adres.
  - Natuurgebieden staan bovenaan, daarna plaatsen van groot naar klein: land, provincie, gemeente, plaats, straat, adres.
  - Bij een land of provincie staan de grootste natuurgebieden daarvan erbij. Heet het land precies zoals je zocht
    ("Costa Rica"), dan staan die bovenaan.
  - **Enter** kiest het bovenste resultaat (gemarkeerd met ↵), ook als de resultaten nog moeten komen.
  - Een land of provincie opent op Verkennen als kader op de kaart, met ernaast de grootste natuurgebieden in beeld.
  - Plaatsen en adressen komen in Nederland van PDOK (tot op het huisnummer) en daarbuiten van Photon
    (OpenStreetMap). Daar staat het land bij, bijvoorbeeld "Manhattan, New York – Verenigde Staten".
  - Bij een plaats buiten Nederland past de straal zich aan de grootte aan, tot 5 km.
- **Klikken op de kaart** (Verkennen). Je ziet welke beschermde gebieden er liggen en kiest daarna de straal. Op een
  telefoon staat de kaart direct onder het zoekveld.
  - Een klik zoomt niet in: de kaart blijft staan. Inzoomen gaat met het scrollwiel, + en − of twee vingers.
  - Naast de kaart staan de grootste natuurgebieden in beeld; schuif of zoom voor andere.
  - Op de andere kaarten (dashboard, omgevingskaarten) zoomt het scrollwiel pas na een klik in de kaart, zodat de
    pagina gewoon scrolt.
  - De kaart begint bij jou in de buurt: ongeveer (±10 km, uit je IP-adres, zonder vraag en zonder iets te bewaren), of
    precies als je de site al toestemming voor je locatie gaf. De knop **Naar mijn locatie** vraagt de precieze plek.
  - Beschermde gebieden van de hele wereld zijn gekleurd (WDPA); uitzetten kan onder **Meer opties**.
- **Tekenen** (Verkennen, onder **Meer opties**). Klik de hoeken aan en sluit het vlak. Een vlak dat zichzelf kruist
  wordt geweigerd.
- **Uit je volglijst** (Verkennen, Mijn Symbios, Vergelijken, de tools).
- **Een bekend gebied** (Verkennen, de tools): acht Natura 2000-gebieden als startpunt.

### Buiten Nederland

Elke plek op de wereld werkt. Buiten Nederland gebruikt Symbios alleen de bronnen die de hele wereld dekken (zie
[Gegevens](gegevens.md)):

- **Weer, bodem en brandrisico:** zijn er overal, vanaf 2016.
- **Stikstofdioxide en fijnstof:** zijn er overal. Buiten Europa komen ze uit het wereldwijde luchtmodel, met grovere
  cellen (ongeveer 45 km) en vanaf medio 2022.
- **Ammoniak:** alleen binnen Europa. Daarbuiten staat er een uitleg in plaats van een grafiek.
- **Grondwater:** alleen in Nederland (BRO-peilbuizen). Daarbuiten staat er een uitleg.
- **Beschermde gebieden:** overal (WDPA), in Nederland met de grenzen van PDOK.
- **Soorten (GBIF), bodemkaart (SoilGrids) en omgevingskaarten:** werken overal.
- **De kaart:** in Nederland de grijze PDOK-kaart, daarbuiten OpenStreetMap in dezelfde grijze stijl.

Seizoenen volgen het halfrond: op het zuidelijk halfrond is het groeiseizoen (voor het neerslagtekort en de
score) oktober–maart. Het brandrisico rekent met de daglengte van de breedtegraad.

## Het dashboard van een plek

Bovenaan staan de naam, de soort plek, de oppervlakte en knoppen om de plek te **volgen** (★), het **rapport** te
openen en een **link te delen**. Bij een plek staat er "Cirkel van 1 km rond Boxtel", met een keuzelijst om de straal
te veranderen. Daaronder de tijdkeuze en de tabbladen.

### Tijdkeuze

Eén keuze stuurt alles: de toestand, de tegels, de kaart, de soorten en de grafieken.

- **Periode:** dag, week (standaard), maand, jaar, 5 jaar, alles of eigen data (van–tot).
  - De toestand gaat over dezelfde dag, week, maand of jaar. Bij 5 jaar, alles of eigen data over het laatste jaar.
  - Een grafiek van één dag is één punt: bij Dag tonen de grafieken een week.
- **Weergave** (alleen op de thematabbladen):
  - **Per:** automatisch, dag, week, maand of jaar. Automatisch kiest een stap die bij de periode past.
  - **Maatregelen tonen:** zet je eigen maatregelen als lijnen in de grafieken.
  - **Advieswaarden tonen:** zet de grens (bijvoorbeeld de WHO-advieswaarde) als lijn in de grafiek.

Een grafiek kan een eigen periode krijgen. Er staat dan **Aangepast** bij, met een knop terug naar de periode van
bovenaan. De standaard is aan te passen onder [Instellingen](#instellingen) → Geavanceerd. Bij een grafiek per dag die
tot gisteren loopt, staat de verwachting voor de komende dagen erachter als stippellijn (weer 7 dagen, lucht 4–5).

Elke grafiek heeft links een astitel met de grootheid en eenheid ("Grondwaterstand (m onder maaiveld)"). Op de
tijdas staan maanden ("jan", "feb"; het jaar bij januari als de grafiek meer dan 12 maanden beslaat), bij minder dan
twee maanden dagen ("30 nov"). De as begint bij 0, behalve bij temperatuur, pH en hoogtes ten opzichte van NAP:
daar zegt 0 niets. Onder de titel staat welke dagen of maanden de grafiek echt laat zien. Tabel en export staan
onder **Meer**.

### Overzicht

- **Waarschuwingen** die je zelf hebt ingesteld en die nu overschreden worden.
- **Wat wil je weten?** Vragen in gewone taal (droger dan normaal, brandrisico, stikstof, soorten, natuurtypen,
  vergelijken). Een vraag opent het tabblad en de grafiek met het antwoord.
- **Thema's:** biodiversiteit, water, bodem, klimaat en weer, lucht en stikstof. Elk met de echte meetwaarde van de
  maatstaf die het slechtst scoort (met de grens of wat gewoon is) en een status (goed, aandacht, slecht); onder
  Instellingen kun je in plaats daarvan een score van 0 tot 100 kiezen. Klik op een thema om naar het tabblad te gaan.
- **Wat speelt mee:** één regel per maatstaf die aandacht vraagt of slechter wordt:
  - een zin of hij de volgende periode (even ver vooruit als de score) waarschijnlijk verbetert, en waardoor:
    *Verbetert waarschijnlijk komende week, omdat er meer wind verwacht wordt*, of *Zal waarschijnlijk niet verbeteren komende
    week*;
  - de waarde nu en wat ze dan waarschijnlijk is, met de grens of wat gewoon is.
  - De verbanden, en na hoeveel tijd ze doorwerken, komen uit de gegevens van de plek zelf.
  - Zie [Berekeningen](berekeningen.md#wat-speelt-mee).
- **Kaart** met de grens van de plek, peilbuizen, soortwaarnemingen (donkergeel) en brandhaarden van de laatste tien
  dagen (oranje, NASA FIRMS).
  - Onder **Kaartlaag** kies je één laag van de bron zelf: bodemkaart, habitattypen, Natuurnetwerk Nederland,
    landbouwpercelen (BRP, zichtbaar als je inzoomt) en stikstofdepositie (RIVM), alleen in Nederland; of overal
    landbedekking (ESA WorldCover), beschermde gebieden (WDPA) en boomkroonverlies 2001–2023 (Global Forest Watch).
    Met legenda; klik op de kaart voor wat de laag op die plek
    zegt. De keuze staat in de URL (`kaartlaag`).
- **Toestand** (bovenaan, boven de tabbladen): het oordeel en hoeveel maatstaven goed zijn (of het getal van 0 tot
  100), met een regel die zegt waarom ("Vooral door water en lucht") en de verandering ten opzichte van een jaar
  eerder in woorden.
  - Is de slechtste maatstaf van een thema niet goed, dan staat erbij hoe die zich verhoudt tot eerdere jaren
    ("droger dan alle 10 eerdere jaren").
  - Een thema met gewicht 0 (Instellingen → Score) telt niet mee in het oordeel, de reden en hoeveel maatstaven
    goed zijn.
  - Is er geen toestand, dan staat er wat ontbreekt en wat je kunt doen (bijvoorbeeld een langere periode kiezen).
  - Zolang een bron nog laadt, tonen alle scorevlakken een laadcirkel. Valt een bron uit, dan staat dat er apart bij.
- **Opbouw van de toestand** (ingeklapt): per onderdeel de waarde, waarmee die vergeleken wordt en het oordeel, en
  de toestand in dezelfde periode van eerdere jaren. Hoe de score werkt staat in
  [Berekeningen](berekeningen.md#toestandsscore).

### Thematabbladen (Biodiversiteit, Water, Bodem, Klimaat en weer, Lucht)

Per thema zie je:

- **Waarom het ertoe doet**, in één of twee zinnen bovenaan.
- **Tegels** met de nieuwste waarde, de verandering en of die actueel is. Een tegel opent zijn grafiek eronder.
- **De grafiek** van de gekozen tegel, met tabelweergave en export naar CSV, SVG of PNG (onder **Meer**).
  - **Eerdere jaren:** een schakelaar in de grafiek die dezelfde periode in eerdere jaren als staafjes naast elkaar
    zet (hoogstens een jaar lang). Temperatuur en NAP als punten: daar is 0 geen nulpunt.
- Meetwaarden zonder gegevens staan als één regel met de reden.
- Bij klimaat, lucht en bodem een **omgevingskaart**:
  - Een raster van modelpunten rond de plek: nu of op een gekozen dag.
  - Bij inzoomen wordt het raster fijner, tot de resolutie van het model.
  - De kleurschaal blijft gelijk bij inzoomen en schuiven. Hij wordt opnieuw bepaald bij een andere meetwaarde, een
    ander moment of nieuwere modeltijd.
  - Bij bodem ook de pH- en CEC-kaart van SoilGrids.
- Bij water de **peilbuizen** in en rond het gebied. Kies een buis om zijn reeks te zien.
- Bij water in Nederland ook **oppervlaktewater**: de laatste meting van watertemperatuur, waterstand en troebelheid bij
  het dichtstbijzijnde meetpunt van Rijkswaterstaat tot 10 km buiten het gebied. Telt niet mee in de score.
- Bij bodem de **bodemeigenschappen** van SoilGrids op de plek. Dit is een modelschatting, geen meting.
  - Tegels voor de bovenste 5 cm: textuur (klei, silt en zand, met de textuurklasse), pH, CEC, organische koolstof,
    stikstof, C/N-verhouding, dichtheid en grind.
  - Een bodemprofiel tot 2 m: per laag de textuur als balk en de belangrijkste eigenschappen.
- Bij biodiversiteit ook **groenheid en kroonvocht** uit Sentinel-2, per maand. Ze laden pas als je het tabblad opent.
- Bij biodiversiteit de **natuurtypen**:
  - **Habitattypen** (alleen Nederland): per type de oppervlakte en de kwaliteit (goed, matig, slecht, onbekend) volgens de
    habitattypenkaart. Bij een Natura 2000-gebied het hele gebied; bij een andere plek de vlakken die het kader raken.
  - **Landbedekking** (overal): het aandeel bomen, grasland, akkers, water, bebouwing … binnen de grens (ESA WorldCover
    2021).
- Bij lucht ook de **meting van het dichtstbijzijnde station** (Luchtmeetnet in Nederland, OpenAQ elders) als tweede
  lijn, per dag of week over de laatste vijf weken.

Meetwaarden per thema:

- **Water:** grondwaterstand (m onder maaiveld), neerslagoverschot.
- **Bodem:** bodemvocht (0–7 cm), bodemvocht diep (28–100 cm), bodemtemperatuur.
- **Klimaat en weer:**
  - temperatuur, hoogste en laagste temperatuur;
  - neerslag, verdamping, neerslagtekort;
  - luchtvochtigheid, wind, zonneschijn (uren);
  - brandrisico (FWI);
  - tegels **Vorstdagen** en **Langste droge periode** over de gekozen periode, met wat gewoonlijk is en (bij vorst)
    hoeveel vorstdagen de komende week verwacht worden. Ze tellen niet mee in de score.
  - Laagste temperatuur en zonneschijn laden pas op dit tabblad (een tweede aanvraag bij Open-Meteo); ze staan niet in
    de analyse en niet bij de waarschuwingen.
- **Lucht:** ammoniak, stikstofdioxide, fijnstof (PM2,5).
- **Biodiversiteit:** waarnemingen per maand en soorten per jaar (GBIF). Wordt er weinig gekeken, dan staat erbij
  hoeveel soorten er waarschijnlijk minstens zijn.

### Soorten

De soorten die in de gekozen periode in het gebied zijn waargenomen (GBIF):

- het totaal aantal waarnemingen en soorten;
- het kritische niveau voor ammoniak op deze plek (1 of 3 µg/m³) en waarom: hoeveel soorten korstmos en mos er in het
  wild gezien zijn (zie [Berekeningen](berekeningen.md#toestandsscore));
- de 25 meest gemelde, te filteren met chips per groep (één of meer tegelijk, of "Alle": vogels, zoogdieren,
  reptielen en amfibieën, insecten, planten, korstmossen en mossen, paddenstoelen) en te sorteren op het aantal
  waarnemingen (klik op de kolomkop), met het aantal waarnemingen als balk en de ammoniakgrens die de soort met
  zich meebrengt (korstmos en mos 1, andere planten 3, dieren geen);
- wanneer welke soort te zien is (per maand);
- wat de planten zeggen: het gemiddelde van de Ellenberg-waarden voor vocht, zuurgraad en voedselrijkdom van de wilde
  vaatplanten (laatste 10 jaar), naast de grondwaterstand (peilbuis dichtbij) en de pH van de bodemkaart, met "past"
  of "wijkt af" (zie [Berekeningen](berekeningen.md#wat-de-planten-zeggen)).

Alleen wilde waarnemingen tellen: niet wat in een dierentuin, botanische tuin of kinderboerderij gehouden of gekweekt
wordt. Soorten en waarnemingen hebben overal dezelfde kleur: donkergeel.

Namen zijn Nederlands in de Nederlandse weergave en Engels in de Engelse, met de wetenschappelijke naam als er geen
gewone naam is.

### Analyse

- **Voorspellen.**
  - Kies een meetwaarde, of een eigen reeks uit de groep "Eigen metingen".
  - Stel in:
    - de methode (standaard automatisch);
    - hoeveel van het verleden mee mag doen (3 jaar, 5 jaar of alles);
    - hoe ver vooruit (3 tot 24 maanden).
  - De band is altijd 95%: met 95% kans valt de echte waarde erbinnen.
  - Je ziet:
    - de voorspelling met band; de dagen van de lopende maand die al gemeten zijn tellen mee, dus de eerste maand is
      het nauwkeurigst;
    - per maand vooruit de verwachte fout;
    - hoe nauwkeurig de methode bij de toets was, en of dat beter is dan het gemiddelde van de kalendermaand.
  - Heeft een reeks minder dan 24 maanden, dan rekent Symbios eerdere maanden terug uit het verband met weer, bodem
    en lucht.
    - Dat gebeurt alleen als dat verband een eerlijke toets doorstaat.
    - Teruggerekende maanden staan gestippeld en heten "Berekend".
    - Zie [Berekeningen](berekeningen.md#eerdere-maanden-terugrekenen).
- **Afwijkingen:** maanden die ongewoon hoog of laag waren voor die tijd van het jaar, met de afwijking in de eenheid
  van de meetwaarde en hoe bijzonder de maand was (zeer ongewoon of extreem).
- **Verbanden:** twee meetwaarden tegen elkaar, met als titel een vraag ("Hangen neerslag en grondwaterstand samen?"),
  hoe sterk het verband is (r en ρ), het aantal maanden, een trendlijn en één zin als conclusie.
  - Je kunt een vertraging kiezen (0 tot 6 maanden) en het seizoen eruit halen.
  - Een verband is geen bewijs van een oorzaak.
- **Alle verbanden:** elk verband dat Symbios kent (bijvoorbeeld neerslagoverschot → bodemvocht), met de richting,
  hoe sterk het hier is en wat de verwachting voor de komende week over de oorzaak zegt.

### Beheer

- **Opnieuw berekenen:** haalt de bronnen opnieuw op en rekent de score opnieuw uit. Dat kan hoogstens een keer per
  tien minuten, om de bronnen te sparen.
- **Waarschuwingen:** stel een grens in, bijvoorbeeld "ammoniak boven 3 µg/m³".
  - Je ziet de waarschuwing op het dashboard en onder Mijn Symbios.
  - Alleen actuele metingen tellen: hoogstens een week oud.
- **Maatregelen:** leg vast wat er in het gebied is gedaan, met datum en notitie. Ze verschijnen als lijnen in de
  grafieken.
- **Eigen metingen uploaden:**
  - Een CSV met twee kolommen: datum (`JJJJ-MM-DD` of `DD-MM-JJJJ`) en waarde.
  - Scheiding met puntkomma, komma of tab; decimalen met punt of komma.
  - Een kopregel mag; hoogstens 20.000 regels en 2 MB.
  - Regels die niet kloppen worden overgeslagen, met de reden erbij.
  - Er is een voorbeeldbestand om te downloaden.
  - Het bestand blijft in je browser.
  - Een eigen reeks staat daarna in de Analyse-tab, om te voorspellen en te vergelijken met de andere meetwaarden.

## Rapport

Het rapport (`/gebieden/…/rapport`) zet de toestand, het verloop van de belangrijkste meetwaarden, de meest gemelde
soorten van het laatste jaar, de vastgelegde maatregelen en de bronnen op een pagina die je kunt afdrukken of als PDF
bewaren.

## Vergelijken

Op `/vergelijken` zet je plekken of jaren naast elkaar. Eerst kies je de plekken; daarna verschijnen meetwaarde en
periode.

- **Plekken:** tot drie, uit zoeken of je volglijst. Kies een periode.
- **Twee jaren:** een plek, twee jaren, en welke maanden (bijvoorbeeld april–september).
- **Meetwaarde:** alle 17 meetwaarden zijn te kiezen.

Elke plek verschijnt zodra die geladen is; een plek die nog laadt staat eronder vermeld.

Je krijgt een grafiek, een samenvatting (gemiddelde, minimum, maximum, aantal maanden) en daaronder **Wat betekent
dit?**. Die uitleg bestaat uit vier delen:

1. **Wat je ziet**, met de getallen. Bijvoorbeeld: "De dalen (de droogste maanden) van Veluwe en Biesbosch liggen
   ongeveer even hoog, maar de pieken (de natste maanden) van Biesbosch liggen veel hoger."
2. **Wat dat betekent** voor die soort meetwaarde, met **mogelijke oorzaken** (die meet Symbios niet). Bij bodemvocht:
   in droge tijd drogen beide even ver uit, maar in natte tijd wordt de Biesbosch natter; mogelijke oorzaken zijn klei
   of veen tegenover zand, of aanvoer door rivier of kwel. Elke soort meetwaarde heeft een eigen uitleg. Bij
   temperatuur en zon staat erbij hoeveel graden een plek dichter bij of verder van de evenaar ligt.
3. **Wanneer de pieken vallen** (eerder, later, of omgekeerd op het andere halfrond) en of de reeksen **samen op en
   neer gaan**: over het jaar en los van het seizoen, ook als ze juist tegengesteld lopen.
4. **Waar je op moet letten.**
   - Liggen twee plekken in dezelfde modelcel, dan zeggen verschillen weinig.
   - Modelwaarden zien geen plaatselijke verschillen zoals een sloot of bosrand.
   - Peilbuizen kunnen op verschillende diepten staan.

Bij drie plekken wordt elke plek tegenover de eerste beschreven. Bij twee jaren is de oorzaak het weer van dat jaar,
niet de plek. Hoe de patronen bepaald worden staat in [Berekeningen](berekeningen.md#de-uitleg-bij-vergelijken).

## Mijn Symbios

Op `/mijn` staat:

- je **volglijst**;
- je **waarschuwingen**, met een knop om ze allemaal na te lopen;
- je **eigen metingen**.

Zonder account staat dit alleen in deze browser. Wis je je browsergegevens of gebruik je een ander apparaat, dan is
het weg.

## Account en groepen (optioneel)

Een account is alleen nodig om je gegevens op meerdere apparaten te hebben of te delen met een groep.

- **Inloggen** (`/inloggen`): met een link per e-mail of met Google.
- **Groepen:**
  - Maak een groep en deel de uitnodigingslink (`/groep/<code>`).
  - Volglijst, waarschuwingen en maatregelen kunnen persoonlijk zijn of van de groep.
  - Wijzigingen van groepsleden komen direct binnen.
- **Ontwikkelaar:** zet in Mijn Symbios aan dat je ontwikkelaar bent om de pagina Developers te zien.
- **Eigen metingen (uploads)** blijven altijd in je browser.

## Instellingen

Op `/instellingen`, bewaard in deze browser:

- **Taal:** Nederlands of Engels.
- **Weergave:** licht, donker of automatisch.
- **Toestand tonen als:** echte waarde (standaard) of een score van 0 tot 100.
- **Grafieken:**
  - Waardeas vanaf 0 (standaard; niet bij temperatuur, pH en NAP) of rond de waarden.
  - Tonen: advieswaarden, maatregelen, weersverwachting, meetstation naast het model, en Eerdere jaren standaard aan.
- **Eenheden:**
  - Temperatuur °C of °F, wind km/u, m/s, Beaufort of mph, neerslag mm of inch. De score en downloads blijven in °C,
    km/u en mm. Een verschil in Beaufort bestaat niet; dat staat in m/s.
  - Grondwater onder maaiveld (standaard) of ten opzichte van NAP. NAP kan alleen bij peilbuizen in Nederland
    (maaiveldhoogte uit de BRO); elders blijft het de diepte. De score rekent altijd met de diepte.
- **Kaarten:**
  - Achtergrond: kaart of luchtfoto (PDOK in Nederland, Sentinel-2 cloudless van EOX elders, minder scherp).
  - Welke lagen op de gebiedskaart eerst aan staan: peilbuizen, waarnemingen, brandhaarden. Waarnemingen die uit
    staan worden niet opgehaald.
  - Omgevingskaarten: rechthoeken, punten of beide, en hoeveel de cellen in elkaar overlopen (vervaging).
- **Leesbaarheid:**
  - Tekstgrootte normaal, groot of groter; beweging zoals het apparaat of minder.
  - Meer details (standaard uit): waar gemeten is (modelcel, afstand), r-waarden bij Vergelijken, uitleg bij vensters
    en gewichten, textuurdelen en C/N. Meldingen die ertoe doen (niet actueel, bron uitgevallen) staan er altijd.
- **Score:** grenzen voor de lucht (WHO 2021, standaard; EU vanaf 2030; EU nu) en het gewicht per thema (0–100, 0 =
  telt niet mee). Wijkt iets af van de standaard, dan staat bij de toestand "Eigen score-instellingen" en zegt het
  rapport welke. Zie [Berekeningen](berekeningen.md).
- **Geavanceerd** (knop onderaan): de standaardkeuzes voor elk gebied.
  - Periode (standaard een week) en stap in grafieken.
  - Voorspellen: methode, hoe ver vooruit en basisperiode.
  - Een keuze in een gedeelde link gaat voor; zonder keuze in de link geldt de standaard van wie kijkt.
- **Alles terugzetten** zet alle keuzes hierboven terug, behalve die onder Taal en weergave.

## Beheer

Op `/beheer`, alleen voor beheerders (de link staat dan onderaan de pagina):

- **Gebruikers en groepen:** aantallen gebruikers (en hoeveel deze week actief), groepen, gevolgde gebieden,
  maatregelen en waarschuwingen.
- **API-gebruik:** per bron hoeveel aanroepen vandaag en deze minuut, tegen de grens, en of de bron aan staat of
  geblokkeerd is.
- **Opslag:** hoe vol de database is, per tabel de grootte en hoe lang rijen bewaard blijven.
- **Grenzen aanpassen:** per bron per minuut en per dag, of uitzetten; de opslaggrenzen (opruimen en alleen-lezen,
  hoogstens 480 MB).

## Overige pagina's

- **Bronnen** (`/bronnen`): per bron wat Symbios ermee doet, waar en hoe fijn ze geldt, over welke periode, de
  licentie, welke meetwaarden eruit komen en waar je op moet letten; verder de betrouwbaarheidsniveaus, wat ontbreekt,
  privacy en links naar de berekeningen.
- **Developers** (`/developers`, alleen voor beheerders en ontwikkelaars): de API, de componenten
  (`/developers/componenten`), de changelogs (`/developers/changelogs`) en de API-testpagina (`/developers/api-test`).
- **Documentatie** (`/documentatie`): deze documentatie, met de changelogs van alle versies (`/documentatie/changelogs`).
