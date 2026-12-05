# 020 – De Worker en de budgetbewaking zonder service role

## Context

- Elke externe aanroep van de Worker gaat via `guarded()` (`001-budgetbewaking.md`), en die praat met Supabase
  (`guard_begin`, `guard_finish`). Daarvoor stond de service role key gepland als Worker-secret.
- Die sleutel kan alles in de database, ook RLS omzeilen. De Worker heeft maar twee functies nodig.
- De sleutels voor KNMI en Copernicus staan al als Worker-secret; de service role key niet. Zolang die ontbreekt, roept
  de Worker niets aan (fail closed).

## Besluit

- Een eigen sleutel voor de Worker: `WORKER_TOKEN` (32 willekeurige bytes), alleen als Worker-secret. In de database
  staat alleen de SHA-256 ervan, in `private.worker_tokens` (niet bereikbaar via de API).
- Twee nieuwe functies, `worker_guard_begin` en `worker_guard_finish` (`supabase/migrations/20261205200000_worker_toegang.sql`):
  ze controleren de sleutel en roepen dan `guard_begin`/`guard_finish` aan. Zonder geldige sleutel: fout 42501.
- De Worker gebruikt de publishable key (openbaar, `vars` in `wrangler.jsonc`) plus `WORKER_TOKEN`.
- `scripts/worker-token.mjs` maakt de sleutel, zet hem met `wrangler secret put` en geeft alleen de SQL met de hash.
  De sleutel zelf wordt nergens getoond of bewaard. Een nieuwe sleutel: script opnieuw draaien, oude rij verwijderen.

## Gevolgen

- Geen service role key nodig; lekt `WORKER_TOKEN`, dan kan iemand alleen de budgetbewaking gebruiken (binnen de
  quota) en is de sleutel met één rij te intrekken.
- Werk dat de Worker later in de database doet (sensoren, satellietcache) krijgt op dezelfde manier eigen functies.
