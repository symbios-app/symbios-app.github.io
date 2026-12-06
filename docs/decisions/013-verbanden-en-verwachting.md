# 013 – Wat speelt mee: verbanden en de verwachting voor de komende week

**Status:** besloten · **Datum:** 2026-12-04

## Context

De gebruiker wil dat alle verbanden tussen meetwaarden in Symbios zitten. Scoort een maatstaf slecht, bijvoorbeeld te
weinig bodemvocht, dan moet het dashboard zeggen wat dat waarschijnlijk oplost (een hoger neerslagoverschot). Zegt een
verwachting dat dat neerslagoverschot over een week veel hoger is, dan moet dat er ook bij staan.

Tot nu toe kon je in de analyse alleen zelf twee reeksen tegen elkaar zetten. Een weersverwachting voor de komende
dagen haalde Symbios niet op: alleen de laatste dagen die het ERA5-archief nog niet heeft.

## Besluit

- **Vaste verbanden, geen AI:** `shared/relations.ts` heeft een lijst van 24 verbanden uit de natuurkunde en ecologie
  (waterbalans, verdamping, FWI, verdunning en uitspoeling van luchtvervuiling, vervluchtiging van ammoniak). Elk
  verband heeft een richting, een vertraging en een soort (rekenregel of proces). `BETTER` zegt welke kant op goed is
  voor de natuur; daaruit volgt welke kant de oorzaak op moet.
- **Getoetst op de plek zelf:** Pearson tussen de maandwaarden zonder seizoen, met de vertraging van het verband. Wijst
  de samenhang hier de andere kant op, dan staat dat erbij en telt het niet mee. Zo blijft het eerlijk: geen verzonnen
  zekerheid.
- **Verwachting uit dezelfde aanvraag:** de aanvraag die de laatste dagen aanvult haalt nu 7 dagen terug en 7 vooruit
  (`past_days=7&forecast_days=7`). Dat is 14 dagen en telt bij Open-Meteo als één aanroep, net als eerst
  (`past_days=10&forecast_days=1`). Archief en verwachting worden aan elkaar gezet zodat FWI en neerslagtekort
  doorlopen, en daarna weer gesplitst: de komende dagen staan in `Series.outlook` en tellen nergens mee in score,
  grafieken of tegels. Cachesleutel `weer4` (`WEATHER_KEY`, ook gebruikt door "opnieuw berekenen").
- **Vergeleken met gewoonlijk:** de week wordt opgeteld (neerslag, verdamping, overschot), als stand aan het eind
  genomen (neerslagtekort) of gemiddeld, en vergeleken met dezelfde 7 kalenderdagen in eerdere jaren (halve of hele
  standaardafwijking: *hoger* of *veel hoger*), met een kleinste spreiding per meetwaarde.
- **Conclusie:** de oorzaken die volgens de verwachting de goede of verkeerde kant op gaan, gewogen naar de toets,
  geven "waarschijnlijk beter", "waarschijnlijk eerst slechter" of "geen duidelijke verandering".
- **Waar:** op het overzicht onder de thema's ("Wat speelt mee"): een kaart per maatstaf die niet goed scoort, en voor
  een goede maatstaf waar de komende week tegenwerkt. In de analyse alle verbanden in één tabel.

## Bijgesteld (5-12-2026)

- Het blok was te uitgebreid. Nu een kort lijstje: één regel per maatstaf met wat helpt, wat de komende week doet en
  een label (waarschijnlijk beter / eerst slechter). Uitleg per verband en de toetsgetallen staan alleen nog in de
  tabel in de analyse.
- Alleen verbanden die op de plek minstens matig samenhangen (|r| ≥ 0,4, goede richting) tellen mee (`solid()`).
  Zonder zo'n verband geen regel, en zonder regels geen blok.

## Bijgesteld (6-12-2026)

- De toets per maand, `solid()` en de conclusie uit de oorzaken zijn vervangen: verbanden worden per plek gezocht met
  vertraging, en de verwachting loopt via het verband. Zie [025](025-verbanden-per-plek.md).

## Gevolgen

- Geen extra aanroepen naar Open-Meteo; wel wordt het weer eenmalig opnieuw opgehaald door de nieuwe cachesleutel.
- Een nieuw verband: voeg het toe aan `LINKS` en geef het een uitleg in `src/i18n/relations.*.ts` (`why`); een nieuwe
  oorzaak krijgt ook een zinsdeel in `causes` en, als het weermodel hem voorspelt, een regel in `OUTLOOK_RULES`.
- Luchtkwaliteit zelf wordt (nog) niet voorspeld; voor ammoniak, stikstofdioxide en fijnstof komt de verwachting uit
  wind, neerslag en temperatuur. De CAMS-verwachting (4 dagen) kan later in dezelfde luchtaanvraag.
