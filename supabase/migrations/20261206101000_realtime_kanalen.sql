-- Realtime via privékanalen in plaats van postgres_changes. Zie docs/decisions/026-zero-trust.md.
--
-- Waarom: bij postgres_changes past Supabase de RLS niet toe op DELETE-meldingen. Iedere ingelogde gebruiker kreeg
-- daardoor van elke verwijderde rij (ook van andere groepen) de sleutel, zoals welk account welke groep verliet, en
-- elke browser las bij elke verwijdering alles opnieuw. Nu stuurt de database zelf een melding zonder inhoud
-- ({"table": …}) naar een kanaal per eigenaar, en mag alleen die eigenaar het kanaal horen:
--   user:<id>   – de gebruiker zelf
--   group:<id>  – de leden van die groep
-- Niemand kan op deze kanalen iets versturen (geen insert-policy). Vereist 20261130150000_groepen.sql.

create or replace function public.announce_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_rows jsonb[] := array[]::jsonb[];
  v_row jsonb;
  v_topics text[] := array[]::text[];
  v_topic text;
begin
  if tg_op <> 'DELETE' then v_rows := v_rows || to_jsonb(new); end if;
  if tg_op <> 'INSERT' then v_rows := v_rows || to_jsonb(old); end if;
  foreach v_row in array v_rows loop
    if tg_table_name = 'groups' then
      v_topics := v_topics || ('group:' || (v_row ->> 'id'));
    else
      if v_row ->> 'group_id' is not null then v_topics := v_topics || ('group:' || (v_row ->> 'group_id')); end if;
      if v_row ->> 'user_id' is not null then v_topics := v_topics || ('user:' || (v_row ->> 'user_id')); end if;
    end if;
  end loop;
  foreach v_topic in array coalesce((select array_agg(distinct t) from unnest(v_topics) t), array[]::text[]) loop
    perform realtime.send(jsonb_build_object('table', tg_table_name), 'change', v_topic, true);
  end loop;
  return null;
end $$;
revoke all on function public.announce_change() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['follows', 'thresholds', 'measures', 'group_members', 'groups'] loop
    execute format('drop trigger if exists announce_change on public.%I', t);
    execute format('create trigger announce_change after insert or update or delete on public.%I
                    for each row execute function public.announce_change()', t);
  end loop;
end $$;

-- Wie welk kanaal mag horen. Een onderwerp dat niet precies op het patroon lijkt, mag niemand horen.
drop policy if exists "symbios: eigen kanaal en groepskanalen" on realtime.messages;
create policy "symbios: eigen kanaal en groepskanalen" on realtime.messages for select to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and case
    when realtime.topic() = 'user:' || (select auth.uid())::text then true
    when realtime.topic() ~ '^group:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.is_member(substr(realtime.topic(), 7)::uuid)
    else false
  end
);

-- De oude weg dicht: geen postgres_changes meer voor deze tabellen.
do $$
declare t text;
begin
  foreach t in array array['follows', 'thresholds', 'measures', 'group_members', 'groups'] loop
    if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime drop table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
