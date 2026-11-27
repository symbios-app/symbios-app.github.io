-- Plak dit in Supabase → SQL Editor en klik "Run".

create table if not exists public.api_snapshots (
  id          bigint generated always as identity primary key,
  source      text        not null,                -- bv. 'open-meteo:amsterdam'
  observed_at timestamptz not null,                -- tijdstip van de meting volgens de bron
  fetched_at  timestamptz not null default now(),  -- wanneer wij hem ophaalden (cache-TTL)
  value       double precision,                    -- één datapunt voor grafiek/analyse
  payload     jsonb       not null,                -- volledige ruwe API-respons
  unique (source, observed_at)                     -- voorkomt dubbele metingen
);

create index if not exists api_snapshots_source_time
  on public.api_snapshots (source, observed_at desc);

-- Row Level Security: iedereen mag lezen; de browser mag alleen bekende bronnen toevoegen.
-- Voor een productiesite: verwijder de insert-policy en laat alleen de
-- GitHub Action (service role key) schrijven.
alter table public.api_snapshots enable row level security;

-- Nieuwere Supabase-projecten geven anon/authenticated niet automatisch tabelrechten.
grant usage on schema public to anon, authenticated;
grant select, insert on public.api_snapshots to anon, authenticated;

drop policy if exists "public read" on public.api_snapshots;
create policy "public read" on public.api_snapshots
  for select to anon, authenticated using (true);

drop policy if exists "public insert known sources" on public.api_snapshots;
create policy "public insert known sources" on public.api_snapshots
  for insert to anon, authenticated
  with check (source in ('open-meteo:amsterdam'));

-- Analyse in de database: dag-aggregaten (gratis, draait binnen je Supabase-quota).
create or replace view public.api_daily_stats
  with (security_invoker = on) as
select
  source,
  date_trunc('day', observed_at) as day,
  count(*)                       as samples,
  avg(value)                     as avg_value,
  min(value)                     as min_value,
  max(value)                     as max_value,
  stddev_pop(value)              as std_value
from public.api_snapshots
group by source, date_trunc('day', observed_at);

grant select on public.api_daily_stats to anon, authenticated;

-- Laat de Supabase-API de nieuwe tabel direct herkennen.
notify pgrst, 'reload schema';
