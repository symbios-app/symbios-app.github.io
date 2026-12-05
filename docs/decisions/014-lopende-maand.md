# 014 – De lopende maand meetellen in de voorspelling

## Context

De voorspelling (`shared/forecast.ts`, zie `008-voorspellen.md`) werkte alleen op afgeronde maanden. De eerste
voorspelde maand is meestal al begonnen. Halverwege december was december dus al voor de helft gemeten, maar die
dagen telden niet mee.

Om te meten wat werkt, zijn de methoden getoetst op 73 echte reeksen:
- KNMI-dagwaarden 2016–2026 van 8 stations (De Bilt, Eelde, Maastricht, De Kooy, Vlissingen, Twenthe, Arcen,
  Heino). Daaruit zijn temperatuur, maximumtemperatuur, neerslag, verdamping, overschot, neerslagtekort,
  luchtvochtigheid en wind gemaakt.
- 9 BRO-peilbuizen op de Veluwe, in Drenthe en in Brabant. Daarvan zijn er 6 met sensoren en 3 handmatig gepeild.

Deze reeksen komen niet van Open-Meteo, dus de daglimiet bleef ongebruikt. De opzet was dezelfde als in 008:
- op elk van de laatste 36 maanden 1–12 maanden vooruit voorspellen, met alleen de gegevens van toen;
- "vandaag" is wisselend dag 4, 11, 18 of 25 van de maand.

De fout staat hieronder als deel van de fout van het gemiddelde van de kalendermaand (lager is beter).

| Soort | Alles (was → nu) | Eerste maand | Tweede maand |
|---|---|---|---|
| Temperatuur | 0,999 → 0,970 | 0,991 → 0,723 | 1,000 → 0,996 |
| Neerslag | 1,000 → 0,963 | 1,000 → 0,652 | 1,000 → 0,992 |
| Verdamping | 0,995 → 0,969 | 0,956 → 0,708 | 0,994 → 0,975 |
| Neerslagtekort | 0,919 → 0,845 | 0,549 → 0,175 | 0,773 → 0,595 |
| Wind | 0,958 → 0,927 | 0,955 → 0,637 | 0,963 → 0,970 |
| Grondwater | 0,733 → 0,692 | 0,423 → 0,255 | 0,541 → 0,501 |
| **Gemiddeld (73 reeksen)** | **0,952 → 0,915** | **0,860 → 0,574** | **0,914 → 0,882** |

- De slechtste reeks ging van 1,002 naar 0,982.
- Van de metingen viel 85% binnen de 80%-band (was 85%).
- De eerste versie vergeleek de dagen van de lopende maand ook met de lopende maand zelf. Bij een put die jarenlang
  zakt, gaf dat een scheve schatting. Nu tellen voor beide alleen dezelfde eerdere maanden.

## Besluit

**De lopende maand telt mee** (`partialMonths` in `shared/monthly.ts`, `nowcast` en `predict` in `shared/forecast.ts`).
- De dagen tot gisteren worden vergeleken met dezelfde eerste dagen van die kalendermaand in eerdere jaren. De vorige
  maand wordt vergeleken met haar kalendermaand. Beide gaan in spreidingen.
- Hoe zwaar elk telt, volgt uit kleinste kwadraten op de eerdere maanden van de reeks zelf (minstens 12).
- Elke methode rekent verder vanaf die schatting. De onzekerheid ervan werkt door met de nawerking van de reeks.
- Een som telt alleen als alle dagen tot nu er zijn.
- De toets doet op elk eerder moment hetzelfde, met evenveel dagen als nu. Daardoor kloppen de gemelde fout en de
  band.

**Niet gedaan:**
- **Een gladder seizoen** (het maandgemiddelde krimpen naar twee golven per jaar, empirisch Bayes):
  - bij korte reeksen sinds 2022 beter (0,966 → 0,941);
  - bij de lange reeksen slechter (0,915 → 0,925), en bij verdamping zelfs 1,13 voor de slechtste reeks.
  - Niet betrouwbaar genoeg.
- **De weersverwachting voor de komende 7 dagen** als extra dagen: niet te toetsen op het verleden zonder bewaarde
  verwachtingen, dus niet toegevoegd. Later wel, met de bewaarde verwachtingen van Open-Meteo: zie `016-weersverwachting-in-voorspelling.md`.

## Gevolgen

- De eerste voorspelde maand is gemiddeld 33% nauwkeuriger. Bij neerslagtekort en grondwater is dat 40–68%.
- Ook verder vooruit is de voorspelling iets beter, vooral bij reeksen met geheugen.
- De Analyse-tab geeft de dagwaarden mee. Voor eigen metingen (uploads) gebeurt hetzelfde.
- Maanden verder vooruit blijven bij weer en lucht nauwelijks beter dan het maandgemiddelde.
