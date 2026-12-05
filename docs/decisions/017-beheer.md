# 017 – Beheer

## Context

De gebruiker wil een beheerpaneel voor het eigen Google-account: API-gebruik (`api_quota`), opslag (grootte,
`storage_guard`, `retention_policy`), gebruikers en groepen (aantallen) en de grenzen kunnen aanpassen.

## Besluit

- **Wie beheerder is** staat in `public.admins` (`user_id`). Die rij is met de hand gezet (SQL), niet in een
  migratie: het e-mailadres hoort niet in de openbare repo.
- **Alles via functies** (`security definer`, `search_path = ''`) die eerst `is_admin()` controleren:
  `admin_overview()` (alles in één aanroep), `admin_set_quota()` en `admin_set_storage()`. De tabel `admins` is
  voor niemand rechtstreeks leesbaar. `anon` mag de functies niet aanroepen.
- **Grenzen met een plafond** tegen tikfouten: per minuut 1–5.000 en niet meer dan per dag, per dag hoogstens 100.000;
  opslag: opruimen vanaf 50 MB, alleen-lezen hoger en hoogstens 480 MB (Supabase Free: 500 MB).
- **Pagina** `/beheer` (`src/features/admin/Admin.tsx`). Voor anderen staat er alleen dat het niet mag. De link staat
  in de voet, alleen voor beheerders (`account.admin`).

## Gevolgen

- De regel "grenzen nooit omhoog zonder akkoord" geldt voor Claude. De beheerder kan ze nu zelf aanpassen, binnen
  het plafond.
- Een tweede beheerder: één `insert` in de SQL Editor.
