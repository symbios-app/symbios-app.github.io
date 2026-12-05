-- De Worker roept de budgetbewaking aan met de publishable key plus een eigen sleutel (WORKER_TOKEN, alleen als
-- Worker-secret). In de database staat alleen de SHA-256 ervan. Zo heeft de Worker geen service role nodig en kan
-- hij alleen deze functies gebruiken. Zie docs/decisions/020-worker-toegang.md.

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.worker_tokens (
  hash bytea primary key,
  note text not null,
  created_at timestamptz not null default now()
);
alter table private.worker_tokens enable row level security;
revoke all on private.worker_tokens from public, anon, authenticated;

create or replace function private.worker_ok(p_token text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p_token), 0) >= 32
     and exists (select 1 from private.worker_tokens t where t.hash = extensions.digest(p_token, 'sha256'));
$$;
revoke all on function private.worker_ok(text) from public, anon, authenticated;

create or replace function public.worker_guard_begin(p_token text, p_key text, p_source text, p_cost int default 1)
returns table (value jsonb, expires_at timestamptz, fresh boolean, granted boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.worker_ok(p_token) then
    raise exception 'geen toegang' using errcode = '42501';
  end if;
  return query select * from public.guard_begin(p_key, p_source, p_cost);
end $$;

create or replace function public.worker_guard_finish(
  p_token text, p_key text, p_source text, p_status int, p_value jsonb default null, p_ttl_seconds int default 1800)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.worker_ok(p_token) then
    raise exception 'geen toegang' using errcode = '42501';
  end if;
  perform public.guard_finish(p_key, p_source, p_status, p_value, p_ttl_seconds);
end $$;

-- Zonder geldige sleutel weigeren beide functies; daarom mogen anon en authenticated ze aanroepen.
revoke all on function public.worker_guard_begin(text, text, text, int) from public;
revoke all on function public.worker_guard_finish(text, text, text, int, jsonb, int) from public;
grant execute on function public.worker_guard_begin(text, text, text, int) to anon, authenticated, service_role;
grant execute on function public.worker_guard_finish(text, text, text, int, jsonb, int) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
