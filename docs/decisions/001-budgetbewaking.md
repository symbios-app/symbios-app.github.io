# 001 – Budgetbewaking: rate limits en 500 MB

**Status:** besloten · **Datum:** 2026-11-27

## Context

We gebruiken gratis API's met harde limieten en een gratis Supabase-database van 500 MB.
Bij overschrijding worden we geblokkeerd (API's) of gaat de database op alleen-lezen.
Afspraken en goede bedoelingen zijn niet genoeg: één bug of één bot kan alles opmaken.

## Besluit

De grenzen worden **in de database afgedwongen**, niet in de code die we schrijven.
Alles staat in `supabase/migrations/20261127200000_budget_guard.sql` en `worker/lib/guard.ts`.

### Rate limits – vijf sloten op de deur

1. **Eén poort.** Elke externe call gaat via `guarded()` in de Worker. De browser roept nooit zelf
   een externe API aan (behalve kaarttegels via WMS/WMTS, die tellen per bezoeker).
2. **Eindig aantal sleutels.** Coördinaten worden met `gridKey()` op een raster afgerond (bijv. 0,1°
   voor Open-Meteo ≈ modelresolutie). Hoeveel bezoekers er ook zijn: maximaal
   *aantal rastercellen × (1 / TTL)* calls.
3. **Harde teller per bron** (`api_quota`, ±50 % van de officiële limiet). `take_quota()` is atomair:
   getest met 40 gelijktijdige verbindingen bij een maximum van 7 → precies 7 toegestaan.
   Onbekende bron = geen toestemming (fail closed).
4. **Automatische rem.** Bij een 429, 5xx of time-out wordt de bron geblokkeerd met exponentiële
   backoff (1, 2, 4 … minuten, max. 6 uur).
5. **Nooit leeg.** Geen quota of storing? Dan geeft `guarded()` de laatst bekende waarde (`stale`)
   – die blijft 7 dagen na verlopen bewaard – of `unavailable`. Er komt nooit een extra call.
   Database onbereikbaar? Dan ook geen call.

### Opslag – vier sloten

1. **Bewaartermijnen** (`retention_policy`): elke groeitabel registreert hoe lang rijen blijven.
2. **Kleine items:** een cache-item mag maximaal 200 kB zijn (databaseregel).
3. **Automatisch ingrijpen** elke 15 minuten (`housekeeping()` via pg_cron):
   - boven **300 MB**: de oudste helft van de cache wordt gewist (cache is altijd opnieuw op te halen);
   - boven **400 MB**: alle groeitabellen gaan op slot (`refuse_when_frozen`). Lezen blijft werken,
     gebruikersgegevens (gevolgde gebieden, sensoren) blijven werken.
   - 's nachts wordt de cache fysiek gecomprimeerd (`vacuum full`), zodat ruimte echt vrijkomt.
4. **Vangnet:** `select * from unguarded_tables` toont elke tabel die vergeten is. Moet leeg zijn.

### Opslagbudget (worst case, uitgaande van 500 actieve rastercellen)

| Wat | Hoe | Schatting |
|---|---|---|
| API-cache | verloopt + wordt gehalveerd boven 300 MB | ≤ 100 MB |
| Dagwaarden (laatste 2 jaar) | 1 rij per cel per dag, `real`-kolommen, geen jsonb | ~45 MB |
| Maandwaarden (tot 40 jaar terug) | 1 rij per cel per maand | ~30 MB |
| Sensor-ruwe data | max. 1 meting per 5 min per sensor, 30 dagen | ~0,5 MB per sensor |
| Brandhaarden (FIRMS) | alleen Europa, 30 dagen | < 5 MB |

Regels die hieruit volgen:
- **Nooit** uurdata voor jaren opslaan: uur → dag (2 jaar) → maand (daarna).
- Meetwaarden in kolommen (`real`), niet als jsonb.
- Alleen data voor cellen/gebieden die echt gebruikt worden, niet heel Europa vooraf.

## Wat dit níét kan garanderen (en wat we dan doen)

- **Gedeelde IP's.** Open-Meteo telt per IP, en Cloudflare Workers delen uitgaande IP's met andere
  klanten. Een 429 door anderen is dus mogelijk. Gevolg: backoff + oude waarde tonen. Structurele
  oplossing als het vaak gebeurt: Open-Meteo-abonnement (eigen key).
- **Bronnen veranderen hun limieten.** Pas dan de rij in `api_quota` aan. SoilGrids is beta en wordt
  soms gepauzeerd: fallback is de PDOK-bodemkaart of SoilGrids-bestanden (WCS/COG).
- **Workers Free: 100.000 requests/dag.** Op het gratis plan kost overschrijding geen geld; de API
  geeft dan tijdelijk fouten. Beperk het met `Cache-Control`-headers zodat browsers antwoorden
  hergebruiken. Statische bestanden tellen niet mee.
- **Commercieel gebruik.** De gratis Open-Meteo-API is alleen voor niet-commercieel gebruik.

## Gevolgen

- Nieuwe databron = eerst een rij in `api_quota`, anders werkt hij niet (zie skill `nieuwe-databron`).
- Nieuwe groeitabel = trigger + bewaartermijn, anders verschijnt hij in `unguarded_tables`
  (zie skill `supabase-migratie`).
- Status bekijken: `select * from budget_status;`
