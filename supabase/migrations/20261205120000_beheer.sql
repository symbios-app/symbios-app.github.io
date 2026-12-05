-- Beheer (/beheer): API-gebruik, opslag, gebruikers en groepen, en de grenzen aanpassen.
-- Wie beheerder is staat in public.admins. Die rij zet de eigenaar met de hand (SQL Editor), niet in de repo:
--   insert into public.admins (user_id) select id from auth.users where email = '<e-mailadres>';
-- Alles loopt via functies die eerst is_admin() controleren; de tabel zelf is voor niemand leesbaar.
-- Vereist 20261127200000_budget_guard.sql en 20261130150000_groepen.sql.

create table if not exists public.admins (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
drop trigger if exists refuse_when_frozen on public.admins;
create trigger refuse_when_frozen before insert on public.admins
  for each row execute function public.refuse_when_frozen();

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.user_id = (select auth.uid()));
$$;

-- Alles voor het paneel in één aanroep.
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_minute timestamptz := date_trunc('minute', now());
  v_day    date        := (now() at time zone 'utc')::date;
begin
  if not public.is_admin() then raise exception 'Geen beheerder' using errcode = '42501'; end if;
  return jsonb_build_object(
    'quota', (select coalesce(jsonb_agg(jsonb_build_object(
        'source', q.source, 'enabled', q.enabled,
        'max_per_minute', q.max_per_minute, 'max_per_day', q.max_per_day,
        'minute_used', case when q.minute_start < v_minute then 0 else q.minute_used end,
        'day_used', case when q.day_start < v_day then 0 else q.day_used end,
        'blocked_until', q.blocked_until, 'errors', q.consecutive_errors, 'official_limit', q.official_limit
      ) order by q.source), '[]'::jsonb) from public.api_quota q),
    'storage', (select jsonb_build_object(
        'size_mb', round(pg_database_size(current_database()) / 1048576.0, 1),
        'soft_limit_mb', g.soft_limit_mb, 'hard_limit_mb', g.hard_limit_mb, 'frozen', g.frozen, 'checked_at', g.checked_at
      ) from public.storage_guard g where g.id = 1),
    'tables', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', c.relname, 'mb', round(pg_total_relation_size(c.oid) / 1048576.0, 2),
        'rows', coalesce(s.n_live_tup, 0), 'keep_days', r.keep_days
      ) order by pg_total_relation_size(c.oid) desc), '[]'::jsonb)
      from pg_catalog.pg_class c
      left join pg_catalog.pg_stat_user_tables s on s.relid = c.oid
      left join public.retention_policy r on r.table_name = c.relname
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'),
    'counts', jsonb_build_object(
      'users', (select count(*) from auth.users),
      'active_week', (select count(*) from auth.users where last_sign_in_at > now() - interval '7 days'),
      'groups', (select count(*) from public.groups),
      'members', (select count(*) from public.group_members),
      'follows', (select count(*) from public.follows),
      'measures', (select count(*) from public.measures),
      'thresholds', (select count(*) from public.thresholds))
  );
end $$;

-- Grenzen van een bron. Met een plafond tegen tikfouten; de echte limiet staat in official_limit.
create or replace function public.admin_set_quota(p_source text, p_per_minute int, p_per_day int, p_enabled boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Geen beheerder' using errcode = '42501'; end if;
  if p_per_minute is null or p_per_day is null or p_per_minute < 1 or p_per_day < 1
     or p_per_minute > 5000 or p_per_day > 100000 or p_per_minute > p_per_day then
    raise exception 'Ongeldige grens' using errcode = '22023';
  end if;
  update public.api_quota
     set max_per_minute = p_per_minute, max_per_day = p_per_day, enabled = coalesce(p_enabled, enabled), updated_at = now()
   where source = p_source;
  if not found then raise exception 'Onbekende bron' using errcode = '22023'; end if;
end $$;

-- Opslaggrenzen. Supabase Free heeft 500 MB; de harde grens blijft daar ruim onder.
create or replace function public.admin_set_storage(p_soft_mb int, p_hard_mb int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Geen beheerder' using errcode = '42501'; end if;
  if p_soft_mb is null or p_hard_mb is null or p_soft_mb < 50 or p_hard_mb > 480 or p_soft_mb >= p_hard_mb then
    raise exception 'Ongeldige grens' using errcode = '22023';
  end if;
  update public.storage_guard set soft_limit_mb = p_soft_mb, hard_limit_mb = p_hard_mb where id = 1;
end $$;

revoke all on function public.is_admin(), public.admin_overview(), public.admin_set_quota(text, int, int, boolean),
  public.admin_set_storage(int, int) from public, anon;
grant execute on function public.is_admin(), public.admin_overview(), public.admin_set_quota(text, int, int, boolean),
  public.admin_set_storage(int, int) to authenticated;

notify pgrst, 'reload schema';
