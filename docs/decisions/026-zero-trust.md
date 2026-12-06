# 026 – Zero trust: minste rechten, alles controleren

**Status:** besloten · **Datum:** 2026-12-06

## Context

Een controle van de backend vond:

- **Open schrijven in de database:** de oude testtabel `api_snapshots` liet iedereen zonder account rijen schrijven
  (met een jsonb-veld zonder grootte) en alles lezen. Iemand had de database tot de opslaggrens kunnen vullen; dan
  gaan alle groeitabellen op slot, ook die van gebruikers.
- **Te ruime standaardrechten:** `anon` en `authenticated` hadden TRUNCATE, REFERENCES, TRIGGER en MAINTAIN op elke
  tabel (TRUNCATE gaat langs RLS heen; via de API niet bereikbaar, maar onnodig).
- **Realtime lekte verwijderingen:** bij `postgres_changes` past Supabase RLS niet toe op DELETE. Elke ingelogde
  gebruiker kreeg de sleutels van verwijderde rijen van iedereen (bijvoorbeeld welk account welke groep verliet), en
  elke browser las bij elke verwijdering alles opnieuw.
- **HTML uit bronnen:** de API-testpagina zette namen uit GBIF, Luchtmeetnet en PDOK ongefilterd als HTML in
  Leaflet-tooltips, op hetzelfde domein als de inlogsessie.
- **Geen beveiligingsheaders** op de site en de API; de API had geen grens per adres en las invoer van elke grootte
  en soort. `/api/health` noemde welke sleutels er zijn.

## Besluit

- **Database:** bezoekers hebben op geen enkele tabel rechten; ingelogde gebruikers alleen op hun eigen tabellen met
  RLS (`20261206100000_minste_rechten.sql`). Ook voor nieuwe tabellen. `api_snapshots` is dicht (de tabel zelf
  blijft tot de eigenaar akkoord geeft om hem weg te gooien).
- **Realtime:** privékanalen `user:<id>` en `group:<id>`. De trigger `announce_change` stuurt alleen de tabelnaam;
  de browser leest de rijen opnieuw via de API (met RLS). Een policy op `realtime.messages` bepaalt wie een kanaal
  mag horen; niemand kan erop sturen (`20261206101000_realtime_kanalen.sql`).
- **Website:** `public/_headers` met een strikte CSP (`script-src 'self'`, geen inline scripts, `connect-src` alleen
  de bekende bronnen, `frame-ancestors 'none'`), HSTS, `nosniff`, `X-Frame-Options: DENY`. Tekst uit een bron die
  Leaflet als HTML toont gaat door `escapeHtml()`. `style-src` staat `'unsafe-inline'` toe: Leaflet en React zetten
  stijlen op elementen; dat voert geen code uit.
- **Worker:** beveiligingsheaders (ook CSP `default-src 'none'`), weigering van `Sec-Fetch-Site: cross-site` (een andere
  site kan geen quotum opmaken via de browser van een bezoeker), rate limiting van Cloudflare per adres (120/min, de
  satelliet 20/min), `POST /api/satellite` alleen als JSON en hooguit 64 kB, KNMI-kaarten niet vóór 1950.
  `/api/health` meldt alleen wat werkt.

## Gevolgen

- De grens per adres telt per Cloudflare-locatie en bij benadering. Valt de teller uit, dan laat de Worker door: de
  harde grens blijft de budgetbewaking, die bij twijfel dichtgaat.
- Een nieuwe bron in de browser vraagt een regel in `connect-src`; `tests/headers.test.ts` vangt een vergeten host
  in de datalaag.
- Nog bij de eigenaar (dashboard): CAPTCHA (Cloudflare Turnstile) bij inloggen tegen het misbruiken van de
  inlogmail, en de wachtwoordcontrole tegen gelekte wachtwoorden (alleen op een betaald plan; Symbios gebruikt geen
  wachtwoorden). De functies `worker_guard_*` zijn bewust voor `anon` aan te roepen: zonder de sleutel van de Worker
  (256 bits) weigeren ze.
