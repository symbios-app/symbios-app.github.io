-- Quota voor de bronnen die de API-verkenner toevoegt (docs/decisions/002-api-verkenner.md).
-- Vereist 20261127200000_budget_guard.sql. De verkenner zelf gebruikt deze tellers niet (die draait in de
-- browser); ze zijn er voor als de Worker deze bronnen gaat aanroepen.
-- 'gbif', 'effis' en 'pdok' bestaan al.

-- Luchtmeetnet: officieel 100 verzoeken per 5 minuten. Verlaging van 30 naar 10 per minuut.
update public.api_quota
  set max_per_minute = 10,
      official_limit = 'Luchtmeetnet: 100 verzoeken per 5 minuten, fair use.',
      updated_at = now()
  where source = 'rivm';

insert into public.api_quota (source, enabled, max_per_minute, max_per_day, official_limit) values
  ('pdok-locatieserver', true,  15, 1000, 'Geen gepubliceerde limiet – conservatief.'),
  ('pdok-ahn',           true,  15, 1000, 'Geen gepubliceerde limiet – conservatief.'),
  ('pdok-bodemkaart',    true,  15, 1000, 'Geen gepubliceerde limiet – conservatief.'),
  ('pdok-gmw',           true,  15, 1000, 'Geen gepubliceerde limiet – conservatief.'),
  -- Uitgeschakeld: bij controle op 28-11-2026 onbereikbaar.
  ('terrascope',         false,  5,  200, 'Geen gepubliceerde limiet – conservatief. ESA WorldCover.'),
  ('eea',                false,  5,  200, 'Geen gepubliceerde limiet – conservatief. EEA Natura 2000.')
on conflict (source) do nothing;

notify pgrst, 'reload schema';
