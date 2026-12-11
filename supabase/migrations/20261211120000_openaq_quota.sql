-- Quota voor OpenAQ v3 (luchtmeetstations wereldwijd, via de Worker). Vereist 20261127200000_budget_guard.sql.
-- Officieel: 60 per minuut en 2000 per uur per sleutel (docs.openaq.org, 11-12-2026). Ongeveer de helft: 15 per minuut
-- (hoogstens 900 per uur) en 10.000 per dag. Stations per cel van 0,1° een week bewaard, dagen per sensor een uur.
-- FIRMS staat al in api_quota ('firms', 20261127200000_budget_guard.sql).
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('openaq', 15, 10000, '60/min en 2.000/uur per API-sleutel; daarboven 429.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
