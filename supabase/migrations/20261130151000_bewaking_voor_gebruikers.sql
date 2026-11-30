-- refuse_when_frozen las storage_guard met de rechten van wie invoegt. Gebruikers (authenticated) mogen
-- storage_guard niet lezen, dus hun inserts in de groepstabellen faalden. De functie draait nu als eigenaar;
-- ze leest alleen de vlag en geeft niets prijs. Vereist 20261127200000_budget_guard.sql.
alter function public.refuse_when_frozen() security definer;
alter function public.refuse_when_frozen() set search_path = public;
revoke all on function public.refuse_when_frozen() from public, anon, authenticated;

notify pgrst, 'reload schema';
