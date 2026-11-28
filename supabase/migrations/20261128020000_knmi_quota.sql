-- Quota voor KNMI. Vereist 20261127200000_budget_guard.sql.
-- Officieel: EDR 200/s en 1000/uur, WMS 20/s en 1000/uur. De budgetbewaking kent geen uurteller, dus
-- 8 per minuut (hooguit 480 per uur, onder de helft van de uurlimiet).
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('knmi-edr', 8, 5000, 'KNMI EDR: 200 verzoeken per seconde, 1000 per uur.'),
  ('knmi-wms', 8, 1000, 'KNMI WMS met sleutel: 20 verzoeken per seconde, 1000 per uur.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
