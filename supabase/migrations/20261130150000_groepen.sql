-- Accounts en groepen: waarschuwingen (grenzen), beheermaatregelen en een volglijst, van één gebruiker óf
-- van een groep. Elk lid van een groep mag de groepsrijen zien en aanpassen; wijzigingen komen via Realtime
-- direct bij de andere leden. Uitleg: docs/decisions/005-groepen.md. Vereist 20261127200000_budget_guard.sql.
--
-- Opslag: elke tabel heeft refuse_when_frozen en harde aantallen per eigenaar (zie de grens-triggers).
-- Uitnodigingen verlopen en worden via retention_policy opgeruimd. Gebruikersgegevens zelf krijgen bewust
-- géén bewaartermijn (dat zou iemands instellingen stilletjes wissen); ze verdwijnen met het account of de groep.

-- ─────────────────────────────────────────────────────────────── 1. Tabellen
create table if not exists public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.group_members (
  group_id     uuid not null references public.groups (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null default 'member' check (role in ('owner', 'member')),
  -- Naam die andere leden zien; nooit het e-mailadres.
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  joined_at    timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

create table if not exists public.group_invites (
  code       text primary key,
  group_id   uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days'
);
create index if not exists group_invites_group on public.group_invites (group_id);

-- Gemeenschappelijk: precies één eigenaar (gebruiker of groep), en wie het laatst wijzigde.
create table if not exists public.follows (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  group_id   uuid references public.groups (id) on delete cascade,
  ref        text not null check (char_length(ref) between 1 and 2000),
  name       text not null check (char_length(name) between 1 and 120),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null)),
  unique nulls not distinct (user_id, group_id, ref)
);

create table if not exists public.thresholds (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  group_id   uuid references public.groups (id) on delete cascade,
  ref        text not null check (char_length(ref) between 1 and 2000),
  area       text not null check (char_length(area) between 1 and 120),
  variable   text not null check (variable ~ '^[a-zA-Z0-9]{1,40}$'),
  operator   text not null check (operator in ('above', 'below')),
  "limit"    real not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);

create table if not exists public.measures (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users (id) on delete cascade,
  group_id   uuid references public.groups (id) on delete cascade,
  ref        text not null check (char_length(ref) between 1 and 2000),
  date       date not null,
  kind       text not null check (kind in ('mowing', 'sodCutting', 'rewetting', 'grazing', 'thinning', 'other')),
  note       text not null default '' check (char_length(note) <= 200),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((user_id is null) <> (group_id is null))
);

create index if not exists follows_user on public.follows (user_id);
create index if not exists follows_group on public.follows (group_id);
create index if not exists thresholds_user on public.thresholds (user_id);
create index if not exists thresholds_group on public.thresholds (group_id);
create index if not exists measures_user on public.measures (user_id);
create index if not exists measures_group on public.measures (group_id);

-- ─────────────────────────────────────────────────────────────── 2. Hulpfuncties
-- security definer, zodat de policies group_members kunnen lezen zonder zichzelf aan te roepen.
create or replace function public.is_member(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m where m.group_id = p_group and m.user_id = (select auth.uid()));
$$;

create or replace function public.is_owner(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.group_members m
                 where m.group_id = p_group and m.user_id = (select auth.uid()) and m.role = 'owner');
$$;

-- Wie wijzigt, wordt vastgelegd; dat kan de gebruiker niet zelf invullen.
create or replace function public.stamp_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end $$;

-- Harde aantallen per eigenaar: 200 gevolgde gebieden, 200 grenzen, 500 maatregelen.
create or replace function public.limit_rows()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_max int := tg_argv[0]::int;
  v_count int;
begin
  execute format('select count(*) from public.%I where user_id is not distinct from $1 and group_id is not distinct from $2', tg_table_name)
    into v_count using new.user_id, new.group_id;
  if v_count >= v_max then
    raise exception 'Hoogstens % rijen per eigenaar in %', v_max, tg_table_name using errcode = '54000';
  end if;
  return new;
end $$;

-- ─────────────────────────────────────────────────────────────── 3. Groepsacties (enige ingang)
-- Groep maken: de maker wordt eigenaar. Hoogstens 10 groepen per gebruiker.
create or replace function public.create_group(p_name text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_group uuid;
begin
  if v_user is null then raise exception 'Niet ingelogd' using errcode = '42501'; end if;
  if (select count(*) from public.group_members where user_id = v_user) >= 10 then
    raise exception 'Hoogstens 10 groepen per gebruiker' using errcode = '54000';
  end if;
  insert into public.groups (name, created_by) values (btrim(p_name), v_user) returning id into v_group;
  insert into public.group_members (group_id, user_id, role, display_name) values (v_group, v_user, 'owner', btrim(p_display_name));
  return v_group;
end $$;

-- Uitnodiging (7 dagen geldig) door elk lid.
create or replace function public.create_invite(p_group uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text := translate(encode(extensions.gen_random_bytes(12), 'base64'), '+/=', '-_');
begin
  if not public.is_member(p_group) then raise exception 'Geen lid' using errcode = '42501'; end if;
  if (select count(*) from public.group_invites where group_id = p_group and expires_at > now()) >= 20 then
    raise exception 'Te veel open uitnodigingen' using errcode = '54000';
  end if;
  insert into public.group_invites (code, group_id, created_by) values (v_code, p_group, (select auth.uid()));
  return v_code;
end $$;

-- Groepsnaam bij een uitnodiging, zodat je ziet waar je lid van wordt (alleen met een geldige code).
create or replace function public.invite_group_name(p_code text)
returns text language sql stable security definer set search_path = '' as $$
  select g.name from public.group_invites i join public.groups g on g.id = i.group_id
  where i.code = p_code and i.expires_at > now();
$$;

-- Lid worden met een geldige code. Hoogstens 25 leden per groep en 10 groepen per gebruiker.
create or replace function public.join_group(p_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_group uuid;
begin
  if v_user is null then raise exception 'Niet ingelogd' using errcode = '42501'; end if;
  select group_id into v_group from public.group_invites where code = p_code and expires_at > now();
  if v_group is null then raise exception 'Uitnodiging ongeldig of verlopen' using errcode = 'P0002'; end if;
  if exists (select 1 from public.group_members where group_id = v_group and user_id = v_user) then return v_group; end if;
  if (select count(*) from public.group_members where group_id = v_group) >= 25 then
    raise exception 'Hoogstens 25 leden per groep' using errcode = '54000';
  end if;
  if (select count(*) from public.group_members where user_id = v_user) >= 10 then
    raise exception 'Hoogstens 10 groepen per gebruiker' using errcode = '54000';
  end if;
  insert into public.group_members (group_id, user_id, role, display_name) values (v_group, v_user, 'member', btrim(p_display_name));
  return v_group;
end $$;

-- Vertrekt de laatste eigenaar, dan wordt het langst zittende lid eigenaar; vertrekt de laatste, dan verdwijnt de groep.
create or replace function public.after_member_left()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- De groep wordt zelf opgeheven (leden gaan mee via cascade): niets te doen.
  if not exists (select 1 from public.groups where id = old.group_id) then
    return null;
  end if;
  if not exists (select 1 from public.group_members where group_id = old.group_id) then
    delete from public.groups where id = old.group_id;
  elsif not exists (select 1 from public.group_members where group_id = old.group_id and role = 'owner') then
    update public.group_members set role = 'owner'
    where (group_id, user_id) = (select group_id, user_id from public.group_members
                                 where group_id = old.group_id order by joined_at limit 1);
  end if;
  return null;
end $$;

-- ─────────────────────────────────────────────────────────────── 4. Triggers
drop trigger if exists after_member_left on public.group_members;
create trigger after_member_left after delete on public.group_members
  for each row execute function public.after_member_left();

do $$
declare t text;
begin
  foreach t in array array['groups', 'group_members', 'group_invites', 'follows', 'thresholds', 'measures'] loop
    execute format('drop trigger if exists refuse_when_frozen on public.%I', t);
    execute format('create trigger refuse_when_frozen before insert on public.%I for each row execute function public.refuse_when_frozen()', t);
  end loop;
  foreach t in array array['follows', 'thresholds', 'measures'] loop
    execute format('drop trigger if exists stamp_change on public.%I', t);
    execute format('create trigger stamp_change before insert or update on public.%I for each row execute function public.stamp_change()', t);
  end loop;
end $$;

drop trigger if exists limit_rows on public.follows;
create trigger limit_rows before insert on public.follows for each row execute function public.limit_rows('200');
drop trigger if exists limit_rows on public.thresholds;
create trigger limit_rows before insert on public.thresholds for each row execute function public.limit_rows('200');
drop trigger if exists limit_rows on public.measures;
create trigger limit_rows before insert on public.measures for each row execute function public.limit_rows('500');

-- Verlopen uitnodigingen een dag na het verlopen opruimen (housekeeping).
insert into public.retention_policy values ('group_invites', 'expires_at', 1)
  on conflict (table_name) do update set keep_days = excluded.keep_days;

-- ─────────────────────────────────────────────────────────────── 5. RLS en rechten
alter table public.groups        enable row level security;
alter table public.group_members enable row level security;
alter table public.group_invites enable row level security;
alter table public.follows       enable row level security;
alter table public.thresholds    enable row level security;
alter table public.measures      enable row level security;

drop policy if exists "leden zien hun groep" on public.groups;
create policy "leden zien hun groep" on public.groups for select to authenticated using (public.is_member(id));
drop policy if exists "eigenaar hernoemt" on public.groups;
create policy "eigenaar hernoemt" on public.groups for update to authenticated using (public.is_owner(id)) with check (public.is_owner(id));
drop policy if exists "eigenaar heft op" on public.groups;
create policy "eigenaar heft op" on public.groups for delete to authenticated using (public.is_owner(id));

drop policy if exists "leden zien elkaar" on public.group_members;
create policy "leden zien elkaar" on public.group_members for select to authenticated using (public.is_member(group_id));
drop policy if exists "eigen naam aanpassen" on public.group_members;
create policy "eigen naam aanpassen" on public.group_members for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "vertrekken of verwijderen" on public.group_members;
create policy "vertrekken of verwijderen" on public.group_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.is_owner(group_id));

-- Persoonlijk: alleen jij. Groep: elk lid.
do $$
declare t text;
begin
  foreach t in array array['follows', 'thresholds', 'measures'] loop
    execute format('drop policy if exists "eigen of groep" on public.%I', t);
    execute format($p$create policy "eigen of groep" on public.%I for all to authenticated
      using (user_id = (select auth.uid()) or (group_id is not null and public.is_member(group_id)))
      with check (user_id = (select auth.uid()) or (group_id is not null and public.is_member(group_id)))$p$, t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
revoke all on public.groups, public.group_members, public.group_invites, public.follows, public.thresholds, public.measures from anon;
grant select, update (name), delete on public.groups to authenticated;
grant select, delete on public.group_members to authenticated;
grant update (display_name) on public.group_members to authenticated;
grant select, insert, update, delete on public.follows, public.thresholds, public.measures to authenticated;
-- group_invites: alleen via create_invite / join_group.

revoke all on function public.is_member(uuid), public.is_owner(uuid), public.create_group(text, text), public.create_invite(uuid),
  public.invite_group_name(text), public.join_group(text, text) from public, anon;
grant execute on function public.is_member(uuid), public.is_owner(uuid), public.create_group(text, text), public.create_invite(uuid),
  public.join_group(text, text) to authenticated;
-- De groepsnaam bij een uitnodiging mag je ook vóór het inloggen zien.
grant execute on function public.invite_group_name(text) to anon, authenticated;
revoke all on function public.stamp_change(), public.limit_rows(), public.after_member_left() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────── 6. Realtime
-- Wijzigingen gaan direct naar de andere leden; Realtime past dezelfde RLS toe.
do $$
declare t text;
begin
  foreach t in array array['follows', 'thresholds', 'measures', 'group_members', 'groups'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
