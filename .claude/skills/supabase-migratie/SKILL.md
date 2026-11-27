---
name: supabase-migratie
description: Gebruik bij elke wijziging aan het Supabase-databaseschema van Symbios – nieuwe tabellen, kolommen, views, functies, PostGIS-queries, RLS-policies of rechten.
---

# Supabase-migratie schrijven

1. **Nieuw bestand**, nooit een oude migratie aanpassen:
   `supabase/migrations/<YYYYMMDDHHMMSS>_<korte_naam>.sql`.
2. **Idempotent** waar mogelijk: `create table if not exists`, `create or replace`,
   `drop policy if exists` vóór `create policy`.
3. **Elke tabel krijgt altijd:**
   ```sql
   alter table public.<tabel> enable row level security;
   grant usage on schema public to anon, authenticated;
   grant select on public.<tabel> to anon, authenticated;        -- alleen wat nodig is
   -- grant insert/update/delete alleen bewust, en altijd met een policy erbij
   ```
   Nieuwere Supabase-projecten geven `anon`/`authenticated` **niet** automatisch rechten;
   zonder `grant` krijg je "permission denied for table".
4. **Policies:** schrijf ze zo smal mogelijk. Gebruikersdata: `using (auth.uid() = user_id)`.
   Schrijven door cron/backend gaat met de service role (die omzeilt RLS) – geef `anon` dan
   géén insert-rechten.
5. **Geodata:** `create extension if not exists postgis with schema extensions;`.
   Kolommen als `geography(Point, 4326)` of `geometry(MultiPolygon, 4326)`, altijd met een
   GiST-index. Gebruik `ST_Contains`, `ST_DWithin`, `ST_ClusterKMeans`/`ST_SnapToGrid` voor
   clustering in SQL, niet in de Worker.
6. **Views** met `with (security_invoker = on)` zodat RLS van de onderliggende tabel geldt.
   Functies die de API aanroept: `security invoker`, tenzij er een goede reden is.
7. **Opslagbudget (500 MB) – verplicht voor elke tabel die groeit:**
   ```sql
   create trigger refuse_when_frozen before insert on public.<tabel>
     for each row execute function public.refuse_when_frozen();
   insert into public.retention_policy values ('<tabel>', '<tijdkolom>', <dagen>)
     on conflict (table_name) do update set keep_days = excluded.keep_days;
   ```
   Historie: uur → dag (2 jaar) → maand. Meetwaarden als `real`-kolommen, geen jsonb.
   Controleer na de migratie: `select * from unguarded_tables;` moet leeg zijn.
   Wijzig nooit `storage_guard` of de grenzen in `api_quota` zonder akkoord van de gebruiker.
8. **Afsluiten met** `notify pgrst, 'reload schema';`.
9. **Uitvoeren:** via de Supabase MCP-server (`apply_migration`) als die gekoppeld is, anders de
   gebruiker vragen het bestand in de SQL Editor te plakken. Controleer daarna met een
   `select` als `anon` dat lezen werkt en schrijven waar nodig geweigerd wordt.
10. Werk de TypeScript-types in `shared/` bij als het schema verandert.
