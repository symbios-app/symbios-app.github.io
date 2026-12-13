---
name: fase-afronden
description: Gebruik wanneer een fase uit CLAUDE.md (of een grotere taak) klaar lijkt en afgerond, gecontroleerd en eventueel gepusht moet worden.
---

# Fase afronden

Loop deze lijst af en meld per punt kort het resultaat aan de gebruiker.

1. **Doelen nalopen.** Lees de fase in `CLAUDE.md` en de bijbehorende delen van `docs/SPEC.md`.
   Maak een lijstje: wat is af, wat niet, wat is bewust uitgesteld.
2. **Tests en build.** `npm test` en `npm run build` moeten slagen. Bij een Worker: ook
   `npx wrangler dev` starten en `/api/health` aanroepen.
3. **Budgetregels.**
   - Zoek naar kale externe `fetch`-calls buiten `guarded()`:
     `grep -rn "fetch(" worker src --include=*.ts --include=*.tsx --include=*.js --include=*.jsx`
     en controleer elke treffer.
   - Database (via Supabase MCP of laat de gebruiker het uitvoeren):
     `select * from unguarded_tables;` moet leeg zijn, `select * from budget_status;` bekijken.
4. **Geheimen.** Controleer dat er geen keys in de code of in `VITE_`-variabelen staan:
   `git grep -n -i -E "service_role|secret|map_key|api[_-]?key" -- ':!*.md' ':!.env.example'`.
5. **Documentatie.** Werk `CLAUDE.md` bij (sectie "Huidige stand" en eventueel de fasering).
   Belangrijke keuzes → `docs/decisions/NNN-titel.md`. Nieuwe bronnen → bronvermelding in de UI.
   Changelogs (met aanvrager), componentenpagina en `docs/nl`/`docs/en`: zie "Bij elke aanpassing" in `CLAUDE.md`.
6. **Handmatige stappen voor de gebruiker.** Zet in een kort lijstje wat de gebruiker zelf moet
   doen: migraties uitvoeren, secrets zetten (`npx wrangler secret put …`), accounts aanmaken.
7. **Commit.** Kleine, duidelijke Nederlandse commitberichten.
8. **Push alleen na akkoord.** Vraag expliciet: "Zal ik pushen naar main? Dat gaat direct live."
9. **Na de push.** Controleer of de Cloudflare-build slaagt (Deployments → View build history),
   en stel de volgende fase voor (in plan mode).
