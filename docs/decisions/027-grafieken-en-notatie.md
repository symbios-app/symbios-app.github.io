# 027 – Grafieken en notatie

## Context

Na een rondgang langs alle pagina's kwamen er punten terug. Grafieken hadden geen astitel. Getallen stonden zonder
eenheid ("Stabiel -0.3"), soms met een punt in het Nederlands. De tijdas toonde volledige datums. Lopende tekst brak
halverwege af. De band had een keuze 80/95 zonder uitleg. Afwijkingen werden als z-score getoond.

## Besluit

- **Eén plek voor notatie:** `src/charts/format.ts`.
  - `formatValue` geeft getal plus eenheid in de taal van de lezer, met een komma in het Nederlands en een punt in het
    Engels. `%` staat direct achter het getal, andere eenheden met een spatie. Afgerond 0 wordt nooit "-0,0".
  - `unitText` vertaalt eenheden: `km/u` → `km/h`, `m -mv` → `m below ground`.
  - `differenceUnit` gebruikt voor een verschil in diepte "m".
  - Tegels, trendlabels, tooltips, tabellen en asgetallen gebruiken allemaal deze functies.
- **Astitel verplicht:** `TimeChart` heeft de verplichte prop `yLabel`: grootheid plus eenheid voluit,
  bijvoorbeeld "Grondwaterstand (m onder maaiveld)". Het spreidingsdiagram heeft titels op beide assen.
- **Tijdas:** `timeTicks` zet alleen maandnamen op het begin van een maand. Het jaar staat alleen bij januari, en
  alleen als de grafiek meer dan 12 maanden beslaat. Onder 62 dagen staan er dagen ("30 nov"): de standaardperiode is
  een week, en daar zou één maandnaam niets zeggen.
- **Lijnen:** monotoon gladgemaakt (`curveMonotoneX`), dus zonder uitschieters die er niet zijn. De lijn breekt bij een
  gat dat groter is dan 2,5 keer de gewone afstand tussen metingen. Punten zijn zichtbaar zolang er hooguit één per
  10 px is; bij een dagreeks over een jaar zou dat een streep stippen worden.
- **Band:** altijd 95%, met een legenda in gewone taal. De breedte komt uit de toets op eerdere maanden (zie 008).
- **Afwijkingen:** de drempel is 2 (was 3,5). De tabel toont de afwijking in de eenheid en "Hoe bijzonder": vanaf 3
  extreem, vanaf 2 zeer ongewoon. Bij drempel 3,5 zou elke rij "extreem" heten.
- **Verbanden:**
  - de titel is een vraag;
  - de getallen staan met een woord erbij ("Matig (r = -0,45)");
  - een trendlijn;
  - één zin als conclusie, met lidwoorden;
  - bij grondwater "dieper" of "minder diep".
- **Grondwater in de tegel:** de waarde is de diepte, maar de trend gaat over de stand: dieper = "Daalt".
- **Bronregel:** "Bron: metingen/waarnemingen/model/satelliet – naam", in plaats van het betrouwbaarheidsniveau.
- **Soorten:** chips per groep (meerdere tegelijk, of "Alle") en sorteren op een kolomkop met een pijl.
- **Tekst:** geen maximale regellengte meer op `p`. Die liet lopende tekst halverwege een kaart afbreken.

## Gevolgen

- Een nieuwe grafiek kan niet zonder astitel; een nieuwe eenheid hoort in `UNITS` in `format.ts`.
- Bij een lange reeks staan er meer maanden in de tabel met afwijkingen; die tabel is te sorteren.
- Tests: `tests/format.test.ts` (notatie, datums, tijdas) en de dashboardtests (chips, sorteren, vraag en conclusie).
