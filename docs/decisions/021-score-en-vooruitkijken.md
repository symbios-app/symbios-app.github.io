# 021 – Echte waarden, water overal, en vooruitkijken over de lengte van de score

## Context

- De gebruiker: "de score moet iets echt meten". Een getal van 0 tot 100 zegt niet wat er gemeten is.
- De waterscore was bijna altijd onbekend: water had alleen grondwater, en dat telde alleen met een peilbuis binnen
  500 m en een meting van hoogstens een week oud. BRO-metingen komen vaak weken later binnen.
- "Wat speelt mee" zei soms "minder wind" terwijl de grafiek meer wind liet zien: de tekst vergeleek de komende week
  met gewoonlijk (eerdere jaren), de grafiek met de afgelopen week. En het keek altijd een week vooruit, ook bij een
  jaarscore.

## Besluit

- **Weergave** (`src/app/preferences.tsx`, `src/features/dashboard/Condition.tsx`): standaard de echte waarde. Per thema
  de meetwaarde van de maatstaf die het slechtst scoort, met de grens of wat gewoon is; bovenaan een oordeel en hoeveel
  maatstaven goed zijn. In Instellingen kan de score van 0 tot 100 terug. Het oordeel volgt uit dezelfde score.
- **Thema's** (`shared/score.ts`): water = grondwater + neerslagoverschot; klimaat en weer = neerslagtekort (groeiseizoen)
  + brandrisico (FWI tegen de EFFIS-grens laag/matig, 11,2; het hele jaar). Grondwater mag tot 92 dagen achterlopen.
- **Vooruitkijken** (`shared/prospect.ts`): de volgende periode is even lang als het scorevenster. Dag en week uit de
  weersverwachting als die de periode dekt, anders (en voor maand en jaar) uit de maandvoorspelling. De verwachte
  waarde krijgt dezelfde regel als de score; 10 punten of een ander oordeel is beter/slechter.
- **Oorzaken** vergelijken de volgende periode met de huidige, net als de grafiek, met als drempel de helft van de
  gewone spreiding van zo'n periode tussen de jaren.

## Gevolgen

- Water heeft overal een score; klimaat en weer ook in de winter.
- Een jaarscore kijkt een jaar vooruit: daar blijft van een afwijking meestal weinig over (terug naar gewoon), tenzij de
  toets een trend laat zien.
- Bij een maand of jaar rekent de pagina een paar maandvoorspellingen extra; dat gebeurt alleen voor de maatstaven van
  de score en hun sterke oorzaken.
