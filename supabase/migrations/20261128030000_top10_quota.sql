-- Quota voor TOP10NL (PDOK OGC API), het snelle overzicht van de boskaart. Vereist 20261127200000_budget_guard.sql.
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('pdok-top10', 60, 3000, 'Geen gepubliceerde limiet – conservatief.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
