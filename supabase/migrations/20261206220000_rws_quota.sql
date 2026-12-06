-- Quota voor Rijkswaterstaat (DD-API 2.0, laatste metingen oppervlaktewater). Vereist 20261127200000_budget_guard.sql.
-- Een officiële limiet is niet gepubliceerd (de documentatie was op 6-12-2026 niet bereikbaar). Voorzichtig gekozen, met
-- akkoord van de gebruiker: 20 per minuut en 1000 per dag. Per meetpunt hooguit één aanvraag per uur (cache, 379 punten).
insert into public.api_quota (source, max_per_minute, max_per_day, official_limit) values
  ('rws', 20, 1000, 'Niet gepubliceerd; documentatie van DD-API 2.0 op 6-12-2026 niet bereikbaar.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
