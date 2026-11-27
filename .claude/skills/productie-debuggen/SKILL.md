---
name: productie-debuggen
description: Gebruik wanneer de live site of API van Symbios niet werkt, een Cloudflare-build faalt, data ontbreekt of verouderd is, of Supabase fouten geeft.
---

# Productieprobleem onderzoeken

Werk van buiten naar binnen en verander niets voordat de oorzaak duidelijk is.

1. **Wat ziet de gebruiker?** Vraag of noteer: URL, foutmelding (letterlijk), sinds wanneer,
   altijd of soms.
2. **Build/deploy.** Laatste build in Cloudflare (Deployments → View build history) of lokaal
   `npm run build`. Faalt de build? Lees de eerste echte fout in de log, niet de laatste regel.
3. **Live logs.** `npx wrangler tail` (vereist `npx wrangler login`) en reproduceer het probleem.
4. **Bekende foutmeldingen:**
   - `permission denied for table` → ontbrekende `grant` (skill `supabase-migratie`).
   - `Could not find the table … in the schema cache` → migratie niet uitgevoerd of
     `notify pgrst, 'reload schema';` vergeten.
   - `Opslaglimiet bereikt` / errcode `53100` → database > 400 MB, zie stap 5.
   - Error 1102 / "Worker exceeded resource limits" → te veel CPU per request; werk naar SQL
     of een GitHub Action verplaatsen.
   - Oude data (`stale`) of `unavailable` met reden `quota` → zie stap 5.
5. **Budget.** Bekijk (via Supabase MCP of SQL Editor):
   ```sql
   select * from budget_status;
   select * from unguarded_tables;
   ```
   Bron geblokkeerd (`blocked_until` in de toekomst)? Dan kreeg de bron 429/5xx – wachten
   is meestal de oplossing. Grenzen **niet** verhogen zonder akkoord van de gebruiker.
6. **Supabase gepauzeerd?** Gratis projecten pauzeren na een week zonder activiteit. Check het
   dashboard en hervat het project.
7. **Oorzaak → kleinste fix.** Schrijf eerst een test die het probleem laat zien, dan de fix.
8. **Afronden.** Leg uit wat er mis was en wat er veranderd is. Push alleen na akkoord.
   Bij een structureel probleem: korte notitie in `docs/decisions/`.
