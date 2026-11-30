-- Indexen op de verwijzingen naar gebruikers (advies van de Supabase-linter): bij het verwijderen van een
-- account hoeft Postgres dan niet de hele tabel te doorzoeken. Vereist 20261130150000_groepen.sql.
create index if not exists groups_created_by on public.groups (created_by);
create index if not exists group_invites_created_by on public.group_invites (created_by);
create index if not exists follows_updated_by on public.follows (updated_by);
create index if not exists thresholds_updated_by on public.thresholds (updated_by);
create index if not exists measures_updated_by on public.measures (updated_by);

notify pgrst, 'reload schema';
