---
name: api-endpoint
description: Gebruik bij het toevoegen of aanpassen van een route in de Symbios-API (Hono-Worker onder /api/*), zoals /api/pins, /api/areas of /api/ingest.
---

# API-endpoint toevoegen

1. **Bestand.** Eén bestand per resource in `worker/routes/<resource>.ts`, gemount in de
   hoofd-app onder `/api/<resource>`.
2. **Invoer valideren.** Controleer elke parameter (type, bereik, lengte) voordat je iets doet.
   Coördinaten: WGS84 binnen geldig bereik. Bbox: maximaal formaat begrenzen, zodat één request
   nooit half Europa opvraagt. Ongeldig → `400` met een duidelijke Nederlandse foutmelding.
3. **Data ophalen.**
   - Uit de eigen database: één query, zwaar rekenwerk in SQL/PostGIS (niet in de Worker:
     10 ms CPU-limiet).
   - Van een externe bron: alleen via `guarded()` (zie skill `nieuwe-databron`).
4. **Antwoordvorm.** JSON met datapunten in het vaste formaat (`value`, `unit`, `source`,
   `observed_at`, `resolution_m`, `confidence_tier`, `status`). Bij `stale` data: meld dat
   in het antwoord (bijv. `"stale": true`), zodat de UI de meetdatum kan tonen.
5. **Caching.** Zet `Cache-Control` passend bij de TTL van de data (bijv.
   `public, max-age=1800` voor weer). Zo hergebruiken browsers het antwoord en blijft het
   aantal Worker-requests laag (Free: 100.000/dag).
6. **Beveiliging.**
   - Gebruikersdata: Supabase-JWT controleren en `user_id` uit het token halen, nooit uit de request.
   - Schrijvende endpoints (zoals `/api/ingest`): sleutel controleren (gehasht vergelijken),
     maximaal 1 meting per 5 minuten per sensor, payload-grootte begrenzen.
   - Service role key alleen server-side gebruiken.
7. **Foutafhandeling.** Nooit stacktraces of interne details teruggeven. Log intern
   (`console.error`, zichtbaar via `npx wrangler tail`).
8. **Tests.** Vitest-test met `app.request()` van Hono: geldige invoer, ongeldige invoer,
   lege resultaten, en (indien van toepassing) zonder/met geldige sleutel.
9. **Documenteren.** Voeg de route met een voorbeeld toe aan de API-lijst in `README.md`.
