# 005 – Accounts en groepen

**Datum:** 30-11-2026

## Context
Waarschuwingen, maatregelen en de volglijst stonden alleen in de eigen browser. De gebruiker wil ze delen
binnen een groep: elk lid kan ze bekijken en aanpassen, en een wijziging komt direct bij iedereen. Zonder
groepen moet alles blijven werken zoals het was, zonder account.

## Besluit
- **Supabase Auth**, alleen als iemand inlogt: e-maillink (geen wachtwoord) en Google. De bibliotheek wordt
  pas geladen bij een bestaande sessie of bij het inloggen (`src/data/remote/client.ts`).
- **Eén tabel per soort item** (`follows`, `thresholds`, `measures`) met precies één eigenaar: `user_id`
  óf `group_id`. Delen = de eigenaar wisselen; terug naar "alleen ik" kan ook.
- **De database bepaalt de toegang (RLS)**: eigen rijen voor jezelf, groepsrijen voor elk lid. Groepen
  maken, uitnodigen en lid worden gaan alleen via functies (`create_group`, `create_invite`, `join_group`)
  met harde grenzen: 10 groepen per gebruiker, 25 leden per groep, 200 grenzen/volgingen en 500 maatregelen
  per eigenaar. `updated_by` en `updated_at` zet de database zelf.
- **Realtime** (`postgres_changes`) meldt wijzigingen; de browser leest daarna de tabel opnieuw. Realtime
  past dezelfde RLS toe.
- **Uitnodigen** met een link (`/groep/:code`, 7 dagen geldig). Andere leden zien alleen de gekozen naam,
  nooit het e-mailadres.
- **Opslag**: alle tabellen onder `refuse_when_frozen`; verlopen uitnodigingen via `retention_policy`.
  Gebruikersgegevens krijgen bewust geen bewaartermijn (dat zou instellingen stilletjes wissen); ze zijn
  begrensd per eigenaar en verdwijnen met het account of de groep.
- De **publishable key** staat in de frontend (bedoeld voor de browser). De service-role-key blijft
  uitsluitend in de Worker.

## Gevolgen
- Zonder account: alles in `localStorage`, zoals voorheen. Met account: nieuwe items gaan naar het account;
  wat nog in de browser staat is zichtbaar als "Alleen op dit apparaat" en kan worden overgezet.
- Migraties: `20261130150000_groepen.sql`, `…151000_bewaking_voor_gebruikers.sql` (de opslagbewaking draait
  nu als eigenaar, anders konden gebruikers niets invoegen) en `…152000_groepen_indexen.sql`.
- **Handmatig in Supabase** (Authentication): de site-URL en redirect-URL's (`https://<site>/auth/terug`,
  `http://127.0.0.1:8787/auth/terug`), de Google-provider (OAuth-client uit Google Cloud) en, voor meer dan
  een paar e-mails per uur, een eigen SMTP-server.
- E-mailmeldingen bij overschreden grenzen zijn nog niet gebouwd.
