-- Budgetbewaking: niemand (ook geen bug) kan rate limits of de 500 MB-opslaggrens overschrijden.
-- Uitleg: docs/decisions/001-budgetbewaking.md
--
-- Onderdelen:
--   api_quota        – harde tellers per externe bron (per minuut en per dag)
--   cache_entries    – één gedeelde, wegwerpbare cache voor alle API-antwoorden
--   storage_guard    – meet de databasegrootte en zet groeitabellen op slot
--   retention_policy – hoe lang data in groeitabellen bewaard blijft
--   guard_begin / guard_finish – de enige twee functies die de Worker aanroept
--   housekeeping()   – elke 15 minuten opruimen + meten (pg_cron)

-- ─────────────────────────────────────────────────────────────── 1. Quota
create table if not exists public.api_quota (
  source             text primary key,             -- bv. 'open-meteo', 'firms'
  enabled            boolean not null default true,
  max_per_minute     int     not null check (max_per_minute > 0),
  max_per_day        int     not null check (max_per_day > 0),
  minute_start       timestamptz not null default date_trunc('minute', now()),
  minute_used        int     not null default 0,
  day_start          date    not null default (now() at time zone 'utc')::date,
  day_used           int     not null default 0,
  blocked_until      timestamptz,                   -- gezet na 429/5xx (exponentiële backoff)
  consecutive_errors int     not null default 0,
  official_limit     text,                          -- documentatie: de echte limiet van de bron
  updated_at         timestamptz not null default now()
);

-- Standaardwaarden: ±50 % van de officiële limiet (veiligheidsmarge).
-- Een bron die hier NIET in staat, mag niets aanroepen (fail closed).
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('open-meteo',    300, 5000, 'Gratis, niet-commercieel: 600/min, 5.000/uur, 10.000/dag (per IP). Geldt voor alle Open-Meteo-API''s samen.'),
  ('soilgrids',       2,  500, 'Fair use: 5 calls/min. REST-API is beta en soms gepauzeerd.'),
  ('firms',         200, 5000, '5.000 transacties per 10 min per MAP_KEY; elke dag in DAY_RANGE telt als 1 transactie.'),
  ('copernicus-sh',  20,  150, 'CDSE gratis: 10.000 requests en 10.000 processing units per maand (reset op de 1e). 150/dag ≈ 4.650/maand.'),
  ('pdok',           30, 3000, 'Geen gepubliceerde limiet – conservatief.'),
  ('bro',            30, 3000, 'Geen gepubliceerde limiet – conservatief.'),
  ('rivm',           30, 2000, 'Geen gepubliceerde limiet – conservatief.'),
  ('gbif',           30, 2000, 'Geen harde limiet, fair use – conservatief.'),
  ('effis',          10,  500, 'Geen gepubliceerde limiet – conservatief.')
on conflict (source) do nothing;

-- Atomair quota reserveren. p_cost = hoeveel "calls" deze aanroep kost
-- (bv. Open-Meteo telt zware requests als meerdere calls, Copernicus: geschatte processing units).
create or replace function public.take_quota(p_source text, p_cost int default 1)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_now timestamptz := now();
  v_min timestamptz := date_trunc('minute', now());
  v_day date        := (now() at time zone 'utc')::date;
  v_ok  boolean;
begin
  if p_cost is null or p_cost < 1 then p_cost := 1; end if;

  update api_quota q set
    minute_used  = (case when q.minute_start < v_min then 0 else q.minute_used end) + p_cost,
    minute_start = v_min,
    day_used     = (case when q.day_start < v_day then 0 else q.day_used end) + p_cost,
    day_start    = v_day,
    updated_at   = v_now
  where q.source = p_source
    and q.enabled
    and (q.blocked_until is null or q.blocked_until <= v_now)
    and (case when q.minute_start < v_min then 0 else q.minute_used end) + p_cost <= q.max_per_minute
    and (case when q.day_start   < v_day then 0 else q.day_used    end) + p_cost <= q.max_per_day
  returning true into v_ok;

  return coalesce(v_ok, false);   -- onbekende bron, uitgeschakeld, geblokkeerd of op = false
end $$;

-- ─────────────────────────────────────────────────────────────── 2. Cache
create table if not exists public.cache_entries (
  key        text primary key,                       -- bv. 'open-meteo:forecast:52.4:4.9'
  source     text not null,
  value      jsonb not null check (octet_length(value::text) <= 200000),  -- max 200 kB per item
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index if not exists cache_entries_expires on public.cache_entries (expires_at);
create index if not exists cache_entries_fetched on public.cache_entries (fetched_at);

-- ─────────────────────────────────────────────────────────────── 3. Opslagbewaking
create table if not exists public.storage_guard (
  id            int primary key default 1 check (id = 1),
  soft_limit_mb int not null default 300,   -- daarboven: oudste helft van de cache weg
  hard_limit_mb int not null default 400,   -- daarboven: groeitabellen alleen-lezen
  frozen        boolean not null default false,
  last_size_mb  numeric,
  checked_at    timestamptz
);
insert into public.storage_guard (id) values (1) on conflict (id) do nothing;

create table if not exists public.retention_policy (
  table_name  text primary key,
  time_column text not null,
  keep_days   int  not null check (keep_days > 0)
);

-- Trigger voor ELKE tabel die kan groeien: weigert nieuwe rijen als de database te vol is.
create or replace function public.refuse_when_frozen()
returns trigger language plpgsql set search_path = public as $$
begin
  if (select frozen from storage_guard where id = 1) then
    raise exception 'Opslaglimiet bereikt: % is tijdelijk alleen-lezen', tg_table_name
      using errcode = '53100';  -- disk_full
  end if;
  return new;
end $$;

drop trigger if exists refuse_when_frozen on public.cache_entries;
create trigger refuse_when_frozen before insert on public.cache_entries
  for each row execute function public.refuse_when_frozen();

-- De bestaande testtabel valt ook onder de bewaking.
do $$
begin
  if to_regclass('public.api_snapshots') is not null then
    execute 'drop trigger if exists refuse_when_frozen on public.api_snapshots';
    execute 'create trigger refuse_when_frozen before insert on public.api_snapshots
             for each row execute function public.refuse_when_frozen()';
    insert into public.retention_policy values ('api_snapshots', 'observed_at', 90)
      on conflict (table_name) do nothing;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────── 4. Worker-interface
-- Stap 1: verse cache? → teruggeven. Anders: quota reserveren (en eventuele oude waarde meesturen).
create or replace function public.guard_begin(p_key text, p_source text, p_cost int default 1)
returns table (value jsonb, expires_at timestamptz, fresh boolean, granted boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_value jsonb;
  v_exp   timestamptz;
begin
  select ce.value, ce.expires_at into v_value, v_exp
  from cache_entries ce where ce.key = p_key;

  if v_exp is not null and v_exp > now() then
    return query select v_value, v_exp, true, false;
  else
    return query select v_value, v_exp, false, take_quota(p_source, p_cost);
  end if;
end $$;

-- Stap 2: resultaat melden. Succes → cache bijwerken. 429/5xx/netwerkfout → backoff.
create or replace function public.guard_finish(
  p_key text, p_source text, p_status int, p_value jsonb default null, p_ttl_seconds int default 1800)
returns void
language plpgsql security definer set search_path = public as $$
declare
  v_errors int;
begin
  if p_status between 200 and 299 then
    update api_quota set consecutive_errors = 0, blocked_until = null where source = p_source;
    if p_value is not null then
      begin
        insert into cache_entries (key, source, value, fetched_at, expires_at)
        values (p_key, p_source, p_value, now(), now() + make_interval(secs => p_ttl_seconds))
        on conflict (key) do update
          set value = excluded.value, fetched_at = excluded.fetched_at, expires_at = excluded.expires_at;
      exception when others then
        null;  -- database vol of item te groot: niet cachen, maar ook niet crashen
      end;
    end if;
  elsif p_status = 429 or p_status >= 500 or p_status = 0 then
    update api_quota
      set consecutive_errors = consecutive_errors + 1,
          blocked_until = now() + least(
            make_interval(mins => power(2, least(consecutive_errors, 9))::int),  -- 1, 2, 4 … 512 min
            interval '6 hours')
      where source = p_source
      returning consecutive_errors into v_errors;
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────── 5. Opruimen & meten
create or replace function public.housekeeping()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r         record;
  n         bigint;
  v_deleted bigint := 0;
  v_size    numeric;
  v_soft    int;
  v_hard    int;
begin
  -- a. Verlopen cache weg (7 dagen respijt: oude waarde dient als noodvoorraad).
  delete from cache_entries where expires_at < now() - interval '7 days';
  get diagnostics n = row_count; v_deleted := v_deleted + n;

  -- b. Bewaartermijnen per groeitabel.
  for r in select * from retention_policy loop
    execute format('delete from public.%I where %I < now() - make_interval(days => %s)',
                   r.table_name, r.time_column, r.keep_days);
    get diagnostics n = row_count; v_deleted := v_deleted + n;
  end loop;

  -- c. Meten en zo nodig ingrijpen.
  select soft_limit_mb, hard_limit_mb into v_soft, v_hard from storage_guard where id = 1;
  v_size := pg_database_size(current_database()) / 1048576.0;

  if v_size > v_soft then
    delete from cache_entries where key in (
      select key from cache_entries order by fetched_at
      limit greatest((select count(*) from cache_entries) / 2, 1));
    get diagnostics n = row_count; v_deleted := v_deleted + n;
  end if;

  update storage_guard
    set frozen = v_size > v_hard, last_size_mb = round(v_size, 1), checked_at = now()
    where id = 1;

  return jsonb_build_object('size_mb', round(v_size, 1), 'deleted_rows', v_deleted,
                            'frozen', v_size > v_hard);
end $$;

-- Overzicht voor het dashboard / jezelf.
create or replace view public.budget_status with (security_invoker = on) as
select
  q.source,
  q.day_used    as calls_vandaag,
  q.max_per_day as max_per_dag,
  round(100.0 * q.day_used / q.max_per_day) as procent_gebruikt,
  q.blocked_until,
  q.consecutive_errors,
  g.last_size_mb as database_mb,
  g.frozen       as opslag_op_slot
from public.api_quota q cross join public.storage_guard g;

-- Vangnet: tabellen die (nog) niet onder de opslagbewaking vallen. Moet leeg zijn,
-- behalve kleine configuratietabellen die hieronder bewust zijn uitgezonderd.
create or replace view public.unguarded_tables with (security_invoker = on) as
select c.relname as table_name
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
  and c.relname not in ('api_quota', 'storage_guard', 'retention_policy')
  and not exists (
    select 1 from pg_trigger t
    where t.tgrelid = c.oid and t.tgname = 'refuse_when_frozen');

-- ─────────────────────────────────────────────────────────────── 6. Rechten
-- Alleen de Worker (service_role) mag hierbij. Bezoekers (anon) niet.
alter table public.api_quota        enable row level security;
alter table public.cache_entries    enable row level security;
alter table public.storage_guard    enable row level security;
alter table public.retention_policy enable row level security;

grant usage on schema public to service_role;
grant all on public.api_quota, public.cache_entries, public.storage_guard,
             public.retention_policy, public.budget_status, public.unguarded_tables to service_role;

revoke all on function public.take_quota(text, int)                         from public, anon, authenticated;
revoke all on function public.guard_begin(text, text, int)                  from public, anon, authenticated;
revoke all on function public.guard_finish(text, text, int, jsonb, int)     from public, anon, authenticated;
revoke all on function public.housekeeping()                                from public, anon, authenticated;
grant execute on function public.take_quota(text, int)                      to service_role;
grant execute on function public.guard_begin(text, text, int)               to service_role;
grant execute on function public.guard_finish(text, text, int, jsonb, int)  to service_role;
grant execute on function public.housekeeping()                             to service_role;

-- ─────────────────────────────────────────────────────────────── 7. Planning (pg_cron)
create extension if not exists pg_cron;

select cron.schedule('symbios-housekeeping', '*/15 * * * *', $$select public.housekeeping()$$);
-- 's Nachts de wegwerpcache fysiek compact maken, zodat vrijgekomen ruimte echt terugkomt
-- (een gewone DELETE verkleint het bestand niet), en daarna opnieuw meten.
select cron.schedule('symbios-compact-cache', '30 3 * * *', $$vacuum full public.cache_entries$$);
select cron.schedule('symbios-remeasure',     '45 3 * * *', $$select public.housekeeping()$$);

select public.housekeeping();

notify pgrst, 'reload schema';
