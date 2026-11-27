---
name: nieuwe-databron
description: Gebruik bij het toevoegen of aanpassen van een externe databron in Symbios (Open-Meteo, SoilGrids, PDOK, BRO, Copernicus, FIRMS, RIVM, GBIF, thuissensoren enz.).
---

# Nieuwe databron toevoegen

Volg deze stappen in volgorde. Lees eerst de betreffende laag in `docs/SPEC.md` §1.

1. **Controleer de bron.** Zoek de actuele documentatie op: endpoint, authenticatie (key/OAuth),
   rate limits, licentie/attributie, CORS. Noteer dit bovenaan het bronbestand in een commentaarblok.
2. **Kies de route.**
   - Bestaat de laag als WMS/WMTS-tegels en is alleen visualisatie nodig? → Laad hem rechtstreeks in
     de kaart. Geen Worker-code. Klaar.
   - Anders: maak `worker/sources/<bron>.ts`.
3. **Implementeer de bron** als pure fetch + parse-functie:
   - Input: `{ lat, lon }` of een geometrie (WGS84) en eventueel een tijdsperiode.
   - Output: een lijst datapunten met `value`, `unit`, `source`, `observed_at`, `resolution_m`,
     `confidence_tier` en `status`.
   - Alle eenheidsconversies via `worker/lib/units.ts` (bijv. SoilGrids pH ÷ 10, Kelvin → °C,
     pH-KCl → pH-H₂O, peilbuis NAP → m -mv). Nieuwe conversie? Voeg hem daar toe, met test.
   - RD New (EPSG:28992) direct omzetten naar WGS84.
   - Ken de confidence tier toe volgens `docs/SPEC.md` §2.
   - Markeer onmogelijke waarden als `suspect` (bijv. pH buiten 2.5–9.5).
4. **Fallback-keten.** Als de laag een NL/EU-bron en een wereldwijde fallback heeft: probeer de
   NL/EU-bron eerst; valt die buiten de dekking of faalt hij, gebruik de fallback. Leg de gekozen
   bron vast in het datapunt.
5. **Cache.** Gebruik `worker/lib/cache.ts` met de TTL uit `docs/SPEC.md` §4. Nooit een externe API
   aanroepen zonder eerst de cache te controleren.
6. **Limieten.** Maximaal 50 subrequests en ~10 ms CPU per Worker-aanroep. Grote responses of
   backfills → script in `scripts/` dat via GitHub Actions draait.
7. **Geheimen.** Keys alleen via `wrangler secret put` / `env`, nooit in de frontend of repo. Voeg de
   naam (zonder waarde) toe aan `.env.example`.
8. **Tests.** Vitest-test met een opgeslagen voorbeeldrespons in `worker/sources/__fixtures__/`
   (geen live-calls in tests). Test minimaal: parsing, eenheidsconversie, tier, suspect-filter.
9. **Attributie.** Voeg de bronvermelding toe aan de UI-attributielijst.
10. **Afronden.** `npm test` en `npm run build` groen, korte commit, en zet de bron in de tabel in
    `README.md`.
