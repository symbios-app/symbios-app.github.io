---
name: drempelregel
description: Gebruik bij het toevoegen of aanpassen van een waarschuwingsregel, stoplichtstatus, brandrisico- of droogtegrens, trendvoorspelling of waarschuwingsbadge in Symbios.
---

# Drempelregel toevoegen

Waarschuwingen zijn altijd **deterministische TypeScript** (0 AI-tokens).

1. **Bron van de grens.** Leg vast waar de grenswaarde vandaan komt (literatuur, officiële
   FWI-klassen, beheerdersafspraak). Zet de bron als commentaar bij de regel. Geen bron?
   Vraag de gebruiker en markeer de grens als "voorlopig".
2. **Vorm.** Pure functie in `shared/rules/<onderwerp>.ts`:
   ```ts
   evaluate(input: { value: number; confidence_tier: 1 | 2 | 3; bostype?: string; trend?: number })
     : { level: 'groen' | 'oranje' | 'rood'; code: string; reden: string }
   ```
   `code` is stabiel (bijv. `ph_laag`, `fwi_hoog`) – die wordt ook gebruikt als cache-sleutel
   voor de AI-uitleg (fase 8).
3. **Per bostype.** Grenzen in een tabel/object per bostype, met een algemene standaardwaarde.
4. **Datakwaliteit meewegen.** Waarden met `status = 'suspect'` nooit laten alarmeren.
   Tier 3-data (grof model) mag hooguit oranje geven, tenzij de gebruiker anders beslist.
5. **Trend.** Voor "toekomstige overschrijding": gebruik de regressie uit
   `worker/lib/regression.ts` / `shared/` en alarmeer alleen bij voldoende datapunten
   (bijv. ≥ 12) en een voorspelling binnen 1–3 jaar.
6. **Stoplicht van een gebied.** Het slechtste niveau van alle regels in dat gebied bepaalt
   de kleur. Rood is gereserveerd voor hoog brandrisico (FWI) en acute problemen (SPEC §3).
7. **UI: "rustig tenzij er een probleem is".** Groen toont niets extra. Oranje/rood: een
   subtiele badge met de `reden` in gewone taal en de meetdatum/bron.
8. **Tests.** Per regel: precies op de grens, net eronder, net erboven, suspect-waarde,
   ontbrekende waarde, elk bostype.
