# 035 – For nature and for you: startpagina, letter, Over ons en inloggen

**Status:** besloten · **Datum:** 2026-12-13

## Context

Feedback van de gebruiker op de site:

- Het slotvlak onderaan de startpagina ligt in het grondwater, maar was bruin. Het moet blauw zijn.
- De golven in het grondwater liepen niet door (knikken op de naad van de herhaalde tegel) en lagen ook over het gesteente.
- De tabbalk van het dashboard bedekt de inhoud; er moet een knopje komen om hem weg en terug te halen.
- Een pagina Over ons, zoals op veel vergelijkbare sites.
- De slogan was te groot en bedekte de walvis in de vallei. De DIN-letter (hoofdletters) moest weg.
- De middelste berg mocht op de Matterhorn lijken. "For nature and for you" erbij, want het was wat saai.
- Inloggen: geen "Of" met één knop, maar "Log in met Google" en "Log in met e-mail" onder elkaar.

## Besluit

- **Letter:** koppen in **Fraunces** (zelf gehost via `@fontsource-variable/fraunces`, bestanden `soft` en
  `soft-italic`, as `SOFT` op 100 voor de ronde vorm), halfvet. Lopende tekst blijft San Francisco/Inter. Kleine
  koppen (voettekst, scorekader) en de laagnamen in de grond staan in de lopende letter. Vervangt de DIN-letter uit 011.
- **Startpagina:** slogan "For nature and for you" (schuin, Engels in beide talen) boven een korte vraag "Hoe gaat het
  met de natuur?" in gewone schrijfwijze, kleiner dan eerst. Op een breed scherm (≥ 72rem) staat de tekst links,
  gelijk met het logo, met de sluier alleen daarachter, zodat de Matterhorn en de walvis vrij liggen. Op smallere
  schermen blijft de tekst gecentreerd boven de berg. De vallei schuift iets omhoog (`object-position: 50% 62%`):
  onderin valt wat gras weg, dat de zode toch bedekt.
- **Matterhorn:** in `public/home/valley-*` is de middelste berg overgeschilderd als een Matterhorn in de stijl van de
  illustratie: een losse, steile piramide met een iets overhellende top, een kam tussen licht en schaduw, een schouder
  rechts en sneeuw vooral op de schaduwkant. De walvis blijft ervoor (masker vanaf de walvis zelf). Gemaakt met
  een eenmalig script (cairo + numpy) op de 1448-versie; de 960-versies en webp zijn daaruit verkleind.
- **Grondwater:** golven als `.stratum-water::before`, pas vanaf de waterspiegel (een lichtere golflijn), in tegels van
  precies twee golflengtes (naadloos) en naar onderen vervagend. Het slotvlak heeft eigen kleuren (`--water-card*`):
  lichtblauw in het licht, donkerblauw in het donker, niet meer via de grondkleuren.
- **Tabbalk:** rechts in de balk een knopje met een pijltje. Omhoog klapt de balk in tot alleen het gekozen tabblad
  (met pijltje omlaag); nog een keer klapt hem weer uit. Onthouden in `symbios:tabbalk-in` (`tabbarFolded` in
  `src/data/local.ts`). Eén knop met `aria-expanded`, zodat de focus blijft staan.
- **Over ons** (`/over-ons`, `src/features/about/AboutUs.tsx`): waarom Symbios, waar het voor staat, voor wie, met de
  vallei als beeld. Geen namen of verhalen over het team: die zijn er (nog) niet aangeleverd en verzinnen doen we niet.
  In de kop op een groot scherm en in de voettekst; op de telefoon blijven er vier tabbladen.
- **Inloggen:** "Log in of maak een account:" met twee witte pillen onder elkaar (teken links, tekst in het midden):
  Google en e-mail. E-mail opent het adresveld met "Stuur een inloglink".

## Gevolgen

- Ongeveer 60 kB extra letter (Fraunces rond, latijn), plus ongeveer 80 kB schuin, alleen geladen waar de slogan staat.
- Andere schermen met lange koppen zien er anders uit; koppen zijn halfvet in plaats van vet.
- Het team kan later op Over ons komen; dan alleen met wat de makers zelf aanleveren.
