# Changelogs

Nieuwste versie bovenaan. Vanaf V3.5 staat bij elke aanpassing wie erom vroeg. English version: [changelogs.md](changelogs.md).

## V3.7:
<!-- 2026-12-18 -->
- tools onder de grond op de startpagina toegevoegd: kaartlagen, vergelijken, rapport, voorspellen, verbanden zoeken, exporteren naar Excel, eigen gegevens, en volgen en waarschuwingen; elke tool vraagt eerst een plek (aangevraagd door een gebruiker)
- export naar Excel toegevoegd met alle reeksen van een plek per dag, week, maand of jaar, met per reeks de bron (aangevraagd door een gebruiker)
- tabblad "Hoe werkt het" toegevoegd, met de stappen, de tools, waar de gegevens vandaan komen en voor wie (aangevraagd door een gebruiker)
- tekst op de startpagina aangepast: "Weet hoe het met je natuurgebied gaat." (aangevraagd door een gebruiker)

## V3.6:
<!-- 2026-12-18 -->
- zoeken aangepast: natuurgebieden eerst, daarna plaatsen van groot naar klein; bij een land of provincie de grootste natuurgebieden ervan (aangevraagd door een expert)
- Enter kiest nu het bovenste zoekresultaat (aangevraagd door een expert)
- kaart van Verkennen aangepast: een klik zoomt niet meer in, een land opent als kader met de grootste natuurgebieden in beeld, en andere kaarten zoomen pas met het scrollwiel na een klik (aangevraagd door een expert)
- score laadt sneller: het weer komt in een paar seconden in plaats van een halve minuut, en wat de score nodig heeft gaat voor (aangevraagd door een gebruiker)
- vragen "Wat wil je weten?" op het overzicht toegevoegd, en per thema een korte regel waarom het ertoe doet (aangevraagd door een gebruiker)
- natuurtypen toegevoegd op Biodiversiteit: habitattypen met oppervlakte en kwaliteit in Nederland, en overal de landbedekking (aangevraagd door een gebruiker)

## V3.5:
<!-- 2026-12-13 -->
- changelogs van alle versies toegevoegd aan de documentatie en het tabblad Developers, in het Nederlands en Engels (aangevraagd door de developer)
- bij elke aanpassing in de changelogs toegevoegd wie erom vroeg (aangevraagd door de developer)
- ontbrekende bouwstenen toegevoegd aan de componentenpagina, zoals het vlak, de filterknoppen en de laadcirkel (aangevraagd door de developer)

## V3.4:
<!-- 2026-12-12 · 6031d68..14c65bf -->
- instellingen voor grafieken toegevoegd: as vanaf 0 of rond de waarden, en verwachting, meetstation en eerdere jaren standaard aan of uit
- keuze van eenheden toegevoegd: °F, m/s, Beaufort, mph en inch
- grondwater ten opzichte van NAP toegevoegd voor Nederlandse peilbuizen
- luchtfoto als kaartachtergrond toegevoegd, en kaartlagen die standaard aan of uit kunnen staan
- tekstgrootte, minder beweging en "Meer details tonen" toegevoegd (technische regels zijn nu standaard verborgen)
- keuze van luchtgrenzen voor de score toegevoegd: WHO 2021, EU vanaf 2030 of EU nu
- gewicht per thema voor de score toegevoegd; bij de toestand staat dan "Eigen score-instellingen"
- opgelost: thema's met gewicht 0 stonden nog in de uitleg van de score
- opgelost: de eenheid van wind op de Engelse omgevingskaart
- CSV-export aangepast: de eenheid staat nu in de kop van de kolom

## V3.3:
<!-- 2026-12-12 · 2ba337b..4c66f19 -->
- uitleg op de vergelijkpagina eerlijker gemaakt: oorzaken die we niet meten heten nu "Mogelijke oorzaken"
- woorden voor verbanden aangepast, zodat ze passen bij hoe sterk een verband echt is
- vergelijkpagina aangepast: die houdt nu rekening met de omgekeerde seizoenen op het zuidelijk halfrond
- pagina's laden sneller: minder aanvragen voor soorten, en water wacht niet meer op alle putten
- vergelijkpagina aangepast: elke plek verschijnt zodra die klaar is
- opgelost: bronnen weigerden aanvragen omdat de site te snel achter elkaar vroeg

## V3.2:
<!-- 2026-12-11 – 2026-12-12 · 50e8615..b18ee30 -->
- peilschaal toegevoegd bij de echte waarden, zodat je ziet of "aandacht" bijna goed of bijna slecht is
- schatting van het aantal soorten toegevoegd voor als er weinig waarnemingen zijn
- grafieken aangepast: de as begint bij 0, behalve bij temperatuur, pH, NAP en luchtdruk
- brandhaarden uit de score gehaald; ze staan nu alleen op de kaart
- opgelost: de procenten in "Zo is de score opgebouwd" tellen nu op tot precies 100%

## V3.1:
<!-- 2026-12-11 · 1d230cf..f8bd1f0 -->
- beschermde gebieden van de hele wereld toegevoegd, op de kaart en als gebied dat je kunt openen
- knop "Naar mijn locatie" toegevoegd; de kaart van Verkennen begint nu bij jou in de buurt
- peilbuizen in Frankrijk en de Verenigde Staten toegevoegd
- rivierafvoer toegevoegd voor plekken bij een rivier
- hoogte, helling en ligging in het landschap toegevoegd aan het tabblad Bodem
- kaartlagen toegevoegd voor beschermde gebieden en verlies van boomkronen wereldwijd
- luchtmeetstations buiten Nederland (OpenAQ) en brandhaarden (NASA FIRMS) toegevoegd
- score aangepast: alle peilbuizen binnen 500 m tellen mee, tot vijf
- Developers-pagina's aangepast: alleen beheerders en ontwikkelaars zien ze nog

## V3.0:
<!-- 2026-12-07 · 830a135..07e4ce7 -->
- één tijdkeuze boven de tabbladen toegevoegd, voor de toestand, tegels, kaart, soorten en grafieken
- reden bij de toestand toegevoegd: welke thema's die omlaag halen, en het verschil met een jaar eerder
- duidelijke foutpagina toegevoegd voor als een gebied niet laadt, met "Opnieuw proberen"
- tegels zijn nu knoppen die de grafiek eronder openen
- overzicht aangepast: de opbouw van de score is ingeklapt
- Verkennen aangepast: de kaart staat direct onder het zoekveld
- op de startpagina de lijst met functies vervangen door drie korte stappen en de tekst in het zoekveld korter gemaakt
- kleine tekst groter gemaakt, en knoppen op een telefoon makkelijker aan te tikken

## V2.9:
<!-- 2026-12-06 · c2decd3..271c212 -->
- kaartlagen toegevoegd: bodemkaart, habitattypen, Natuurnetwerk Nederland en landbedekking
- kaartlagen voor menselijke invloed toegevoegd: landbouwpercelen en stikstofdepositie
- vorstdagen, zonneschijn en de langste droge periode toegevoegd aan Klimaat en weer
- oppervlaktewater van Rijkswaterstaat toegevoegd aan het tabblad Water: watertemperatuur, waterstand en troebelheid

## V2.8:
<!-- 2026-12-06 · 385ff8c..9680ef5 -->
- strengere beveiliging toegevoegd: zo min mogelijk rechten in de database, live updates via privékanalen, beveiligingsheaders en grenzen op de API
- astitels met eenheid toegevoegd aan elke grafiek, en maandnamen op de tijdas
- filters per soortgroep en sorteren op aantal waarnemingen toegevoegd
- getallen en eenheden worden nu overal op dezelfde manier geschreven, in het Nederlands en Engels
- analysepagina aangepast: verbanden als vraag met een conclusie in één zin, en "Hoe bijzonder" bij ongewone maanden
- opgelost: lijnen in grafieken liepen door waar metingen ontbraken

## V2.7:
<!-- 2026-12-06 · d561ed0..0921177 -->
- gemeten luchtkwaliteit van het dichtstbijzijnde Nederlandse station (Luchtmeetnet) toegevoegd naast het model
- "Wat speelt mee" aangepast: verbanden worden nu per plek getoetst, ook met vertraging
- "Wat speelt mee" teruggebracht tot één zin per meetwaarde, zoals "Verbetert waarschijnlijk komende week, omdat …"
- ontwikkelpakketten met bekende kwetsbaarheden bijgewerkt

## V2.6:
<!-- 2026-12-05 · 69b3ee3..7174b9f -->
- satellietgegevens van Sentinel-2 toegevoegd: groenheid en kroonvocht per maand
- toestand aangepast: die toont standaard de echte meetwaarden; 0–100 is nu een instelling
- waterscore aangepast, zodat die overal werkt, ook zonder peilbuis
- Klimaat en weer aangepast: brandrisico telt mee in de score
- "Wat speelt mee" kijkt nu even ver vooruit als de periode van de score
- opslag van het weer van vroeger aangepast, zodat er veel minder aanvragen nodig zijn
- server aangepast: die gebruikt een eigen sleutel met zo min mogelijk rechten voor de database

## V2.5:
<!-- 2026-12-05 · 46d841c..d4eef37 -->
- beheerpagina toegevoegd met API-gebruik, opslag, gebruikers en grenzen
- ammoniakgrens per plek toegevoegd, op basis van de korstmossen en mossen die er groeien
- "wat de planten zeggen" toegevoegd: vocht, zuurgraad en voedselrijkdom volgens de wilde planten
- waarnemingen aangepast: alleen wilde dieren en planten tellen mee
- opgelost: het aantal soorten stopte bij 10

## V2.4:
<!-- 2026-12-05 · 8f9e51b..2f4eafa -->
- weersverwachting voor de komende dagen toegevoegd als stippellijn in grafieken
- Instellingen → Geavanceerd toegevoegd, met je eigen standaardkeuzes
- voorspellingen gebruiken nu ook de al gemeten dagen van deze maand en het verwachte weer
- standaardperiode veranderd naar een week
- opgelost: Klimaat en weer had buiten het groeiseizoen geen score

## V2.3:
<!-- 2026-12-05 · d7f16b5..5cd5f89 -->
- "Wat speelt mee" toegevoegd: waarom een meetwaarde goed of slecht is en wat de komende week waarschijnlijk doet
- tien bodemeigenschappen op zes diepten toegevoegd, met een bodemprofiel
- datums aangepast: een jaar staat er nooit meer met twee cijfers ("dec 26" leek 26 december)
- kleur van soorten en waarnemingen veranderd naar donkergeel, en de tabbladen gegroepeerd
- uitleg die niets toevoegde weggehaald en veel teksten korter gemaakt
- opgelost: meldingen die dubbel stonden op de tabbladen Water en Lucht

## V2.2:
<!-- 2026-12-04 · bdfc1b4..9b78997 -->
- pagina Bronnen toegevoegd, in plaats van Methodologie: per bron wat die levert, waar, de periode en de licentie
- op de startpagina loopt de vallei nu over in de grond met gras, wortels en steentjes in plaats van een harde rand
- op de startpagina de tekst onder de titel weggehaald
- op de startpagina het zoekveld passend gemaakt voor telefoons
- opgelost: te weinig contrast bij gekozen knoppen in de donkere weergave

## V2.1:
<!-- 2026-12-04 · acef7d9..41d6dc4 -->
- nieuw ontwerp toegevoegd met de vallei over de hele startpagina, overdag en 's nachts
- grondlagen toegevoegd waar je langs komt als je op de startpagina naar beneden scrolt
- kleuren van de hele site veranderd naar lila en marineblauw, met nieuwe koppen
- zoekveld op de startpagina veranderd naar een rond veld met de knop erin

## V2.0:
<!-- 2026-12-04 · a4cdd5c -->
- elke plek op aarde werkt nu, met wereldwijd zoeken en de plaatselijke tijdzone
- uitleg op de vergelijkpagina toegevoegd over wat een verschil betekent
- documentatie in het Nederlands en Engels toegevoegd, ook op de site
- soortnamen staan in de Engelse versie nu in het Engels

## V1.7:
<!-- 2026-12-04 · 6e7c28f..cbde48c -->
- automatische voorspelmethode toegevoegd, getoetst op tot 48 eerdere momenten
- zeven meetwaarden toegevoegd, waaronder luchtvochtigheid, wind, verdamping, diep bodemvocht en brandrisico
- eigen geüploade metingen toegevoegd aan voorspellingen en verbanden
- berekende eerdere maanden toegevoegd voor te korte meetreeksen, alleen als de toets goed genoeg is
- onzekerheidsband aangepast, zodat die past bij hoe ver voorspellingen er echt naast zaten

## V1.6:
<!-- 2026-12-03 · 600b261..35515a6 -->
- laadcirkels toegevoegd op elke plek die de score toont
- melding toegevoegd voor als een bron niet antwoordt
- kleurschaal van de omgevingskaart aangepast: die blijft gelijk als je inzoomt of schuift
- opgelost: de score voor lucht verschilde te veel tussen een dag, een week en een maand
- opgelost: het neerslagtekort gaf in de winter altijd 100

## V1.5:
<!-- 2026-12-02 – 2026-12-03 · b4c2a9c..22763bf -->
- eigen logo toegevoegd in de kop en in het browsertabblad
- kleur per onderwerp toegevoegd: natuur, water, bodem, warmte, droogte en lucht
- voettekst toegevoegd met taal en weergave
- ontwerp veranderd naar de stijl van apple.com, met rustige tegels en zwevende tabbladen
- startpagina veranderd, met een donker openingsvlak en rustige effecten

## V1.4:
<!-- 2026-12-01 · 283a8f3 -->
- tabbalk onderin toegevoegd op telefoons
- ontwerp veranderd naar de stijl van iOS: grijze en witte vlakken, schakelaars en schuivende knoppen
- site volgt nu de instellingen van je apparaat voor minder beweging en meer contrast

## V1.3:
<!-- 2026-11-30 · 3a613d7..474c03a -->
- accounts toegevoegd (niet verplicht), met een e-maillink of Google
- groepen toegevoegd om waarschuwingen, maatregelen en gevolgde gebieden te delen, live bijgewerkt
- eigen periode per grafiek toegevoegd
- score en tegels aangepast: metingen ouder dan een week gelden niet meer als actueel

## V1.2:
<!-- 2026-11-30 · b57449c..fd51529 -->
- kaart van de omgeving toegevoegd voor klimaat, lucht, bodem en water, met meer detail als je inzoomt
- vergelijking met dezelfde periode in eerdere jaren toegevoegd
- pagina Instellingen toegevoegd met taal, thema en kaartweergave
- knop toegevoegd om de score opnieuw te berekenen

## V1.1:
<!-- 2026-11-30 · 333e819..ae8a284 -->
- score per dag, week, maand of jaar toegevoegd
- score aangepast: alleen bronnen die dicht genoeg bij het gebied liggen tellen mee
- totaalscore aangepast: één slecht thema valt niet meer weg tegen de andere
- opgelost: lucht boven de advieswaarde scoorde nog als goed
- opgelost: het actieve tabblad viel buiten beeld op kleine schermen

## V1.0:
<!-- 2026-11-30 · 4fd1436..2b97c89 -->
- echte gegevens uit open bronnen toegevoegd en alle voorbeelddata weggehaald
- hetzelfde dashboard voor elke plek toegevoegd: een natuurgebied, een nationaal park, een punt met straal of een eigen getekend vlak
- voorspellingen, ongebruikelijke maanden en verbanden tussen meetwaarden toegevoegd
- pagina toegevoegd om plekken of jaren te vergelijken
- eigen waarschuwingen, maatregelen en metingen (CSV-upload) toegevoegd
- Mijn Symbios, een afdrukbaar rapport en de pagina Methodologie toegevoegd
- export als CSV, SVG en PNG toegevoegd
- titel van de startpagina veranderd naar "Hoe gaat het met de natuur op deze plek?"

## beta7:
<!-- 2026-11-30 · f7b74ed -->
- echte startpagina toegevoegd met een kaart en uitgelichte gebieden
- overzicht van 14 natuurgebieden toegevoegd, met zoeken, filteren en sorteren
- gezondheidsscore toegevoegd, nog op basis van gesimuleerde voorbeelddata

## beta6:
<!-- 2026-11-29 · daa3f92 -->
- basis van het nieuwe platform toegevoegd: indeling, navigatie en herbruikbare onderdelen
- Nederlands en Engels toegevoegd, en een lichte en donkere weergave
- adres van de API-testpagina veranderd naar /developers/api-test
- oude testhomepage weggehaald

## beta5:
<!-- 2026-11-28 · dd1ba18..955322e -->
- eigen server (Worker) toegevoegd en een tabblad met weergegevens van het KNMI, nog niet getest met echte KNMI-antwoorden
- boskaart toegevoegd
- meer lagen toegevoegd aan de combinatiekaart, zoals luchtkwaliteit, waarnemingen en peilbuizen
- instelling toegevoegd voor hoe vloeiend kleuren op de kaarten in elkaar overlopen
- peilbuizen aangepast: sneller, beter verspreid en met een filter op periode

## beta4:
<!-- 2026-11-28 · 12901b8..d7ef393 -->
- volgen van een natuurgebied of een eigen getekend gebied toegevoegd, en alleen dat gebied bekijken
- bostype van een plek toegevoegd
- grondwater toegevoegd als kaart die het hele gebied bedekt
- kleuren aangepast, zodat elke kaart standaard goed contrast heeft

## beta3:
<!-- 2026-11-27 – 2026-11-28 · 4b2cd64..1b5be18 -->
- kleurkaarten met instelbare kleurschalen toegevoegd, en historie als je op een punt klikt
- combinatiekaart met meerdere lagen en berekeningen toegevoegd
- luchtkwaliteit, peilbuizen, soortwaarnemingen, hoogte, bodemkaart, brandkaarten en een zoekbalk toegevoegd
- aanvragen voor het weer aangepast, zodat de daglimiet minder snel bereikt is
- kaart gerepareerd: een wit scherm bij bodemgegevens en getekende lagen die onzichtbaar bleven

## beta2:
<!-- 2026-11-27 · 13e907c..1d8f912 -->
- API-testpagina toegevoegd op /apitest met weer, bodem, Natura 2000-gebieden en grondwater
- basis toegevoegd voor harde grenzen op API-gebruik en opslag

## beta1:
<!-- 2026-11-27 · 2d16689..398bf43 -->
- eerste testwebsite toegevoegd: de temperatuur in Amsterdam met historie en analyse
- opslag in Supabase toegevoegd, met een cache zodat er minder aanvragen nodig zijn
- hosting veranderd van GitHub Pages naar Cloudflare
