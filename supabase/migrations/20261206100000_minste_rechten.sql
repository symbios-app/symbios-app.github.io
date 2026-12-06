-- Minste rechten voor bezoekers (anon) en ingelogde gebruikers (authenticated). Zie docs/decisions/026-zero-trust.md.
-- Vereist 20261127200000_budget_guard.sql, 20261130150000_groepen.sql en 20261205120000_beheer.sql.

-- 1. De oude testtabel api_snapshots (van vóór de budgetbewaking): iedereen kon er zonder inloggen rijen in schrijven,
--    met een jsonb-veld zonder grootte, en alles lezen. Niets gebruikt hem nog. Dicht voor iedereen behalve de eigenaar;
--    de tabel zelf blijft staan (weggooien alleen met akkoord van de eigenaar).
do $$
begin
  if to_regclass('public.api_snapshots') is not null then
    execute 'drop policy if exists "public insert known sources" on public.api_snapshots';
    execute 'drop policy if exists "public read" on public.api_snapshots';
    execute 'revoke all on public.api_snapshots from anon, authenticated';
  end if;
  if to_regclass('public.api_daily_stats') is not null then
    execute 'revoke all on public.api_daily_stats from anon, authenticated';
  end if;
end $$;

-- 2. Alleen de rechten die de site echt gebruikt. TRUNCATE gaat zelfs langs RLS heen; REFERENCES, TRIGGER en
--    MAINTAIN heeft een bezoeker nooit nodig. Tabellen zonder bedoelde toegang: alles weg.
do $$
declare
  r record;
  v_open text[] := array['groups', 'group_members', 'follows', 'thresholds', 'measures'];
begin
  for r in select c.relname, c.relkind from pg_class c
           where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') loop
    if r.relname = any (v_open) then
      execute format('revoke truncate, references, trigger, maintain on public.%I from anon, authenticated', r.relname);
      execute format('revoke all on public.%I from anon', r.relname);
    else
      execute format('revoke all on public.%I from anon, authenticated', r.relname);
    end if;
  end loop;
end $$;

-- Ook voor tabellen die later komen: elke migratie geeft zelf expliciet wat nodig is (zie skill supabase-migratie).
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables from anon, authenticated;

-- 3. rls_auto_enable is een event trigger van Supabase; aanroepen via de API hoeft niemand.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;

notify pgrst, 'reload schema';
