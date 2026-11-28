-- Quota voor de BGT (PDOK OGC API). Vereist 20261127200000_budget_guard.sql.
-- De API-verkenner gebruikt deze teller niet (die draait in de browser); hij is er voor de Worker.
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('pdok-bgt', 30, 3000, 'Geen gepubliceerde limiet – conservatief.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
