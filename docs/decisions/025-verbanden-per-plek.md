# 025 – Verbanden per plek, met vertraging

**Status:** besloten · **Datum:** 2026-12-06 · vervangt de toets en de conclusie uit 013

## Context

- "Wat speelt mee" toetste een vaste lijst verbanden per maand met een vaste vertraging (0 of 1 maand) en noemde welke
  oorzaken veranderen. Of de maatstaf daardoor beter wordt, stond er niet duidelijk.
- De gebruiker wil dat elk verband op de plek zelf berekend wordt (geen vals verband tussen neerslag en grondwater waar
  water slecht wordt vastgehouden), met een vertraging van 1 week, 2 weken of 1 maand. Per maatstaf die niet goed is
  één zin: verbetert waarschijnlijk (en waardoor), of zal waarschijnlijk niet verbeteren.

## Besluit

- **Mogelijke verbanden** blijven een vaste lijst (`LINKS`), uitgebreid met onder meer neerslag/verdamping/bodemvocht
  → grondwater en neerslag/luchtvochtigheid/temperatuur → luchtkwaliteit. Alleen natuurkundig mogelijke oorzaken:
  zoeken over alle paren zou toevallige samenhang als oorzaak noemen.
- **Toets per plek** (`shared/lagged.ts`): vensters van de scorelengte zonder seizoen; regressie *straks = c + φ·nu +
  b·oorzaak* bij vertraging 0, 7, 14 en 30 dagen; telt bij t ≥ 3 en partiële r ≥ 0,2 in de goede richting. De eigen
  stand nu zit erin, zodat traagheid (grondwater) niet aan een oorzaak wordt toegeschreven.
- **Verwachting:** eigen weersverwachting als die de periode dekt; anders het duidelijkste verband met een bekende
  oorzaak (gemeten of uit de weersverwachting); anders de maandvoorspelling. Jaar: alleen de maandvoorspelling.
- **Uitkomst:** dezelfde regel als de score; via een verband ook minstens de halve gewone fout. Reden alleen als de
  oorzaak dezelfde kant op duwt (≥ ¼ gewone fout). Zin: *Verbetert waarschijnlijk …, omdat …* / *Zal waarschijnlijk
  niet verbeteren …* / *Wordt waarschijnlijk slechter …*. Het label (pil) is vervallen: de zin zegt het al.
- **Analyse:** de tabel toont per week of het verband hier te zien is, na hoeveel tijd en met welke partiële r.

## Gevolgen

- Geen extra aanroepen: alles uit de reeksen en de verwachting die er al zijn. Rekenwerk in de browser is klein
  (enkele duizenden dagen per reeks).
- Een nieuwe oorzaak: een regel in `LINKS` en zinsdelen in `src/i18n/relations.*.ts` (`changes` en `was`).
- Een verband is geen bewijs; de vaste lijst houdt het bij wat natuurkundig kan.
