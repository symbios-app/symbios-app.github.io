# 030 – Developers alleen voor ontwikkelaars

## Context

De pagina's voor ontwikkelaars (`/developers`, `/developers/componenten`, `/developers/api-test`) stonden voor iedereen
in de navigatie. Voor gewone gebruikers voegen ze niets toe.

## Besluit

- Zichtbaar voor **beheerders** (`public.admins`) en voor wie in **Mijn Symbios** aanzet "Ik ben ontwikkelaar".
- Die keuze staat in de eigen gebruikersgegevens van Supabase Auth (`user_metadata.developer`), via
  `auth.updateUser`. Geen nieuwe tabel of migratie.
- Het is **alleen weergave**, geen recht: de gebruiker mag `user_metadata` zelf wijzigen, dus geen RLS-policy of
  Worker-route mag erop leunen. Op de pagina's staat niets geheims; de API zelf blijft open zoals hij was.
- Zonder toegang tonen de pagina's een lege staat met de weg naar inloggen of Mijn Symbios; de link in kop en voet
  verdwijnt.

## Gevolgen

- De browsercontrole ziet zonder account alleen die lege staat; de ontwerponderdelen worden getoetst in
  `tests/account.test.tsx` (nagebootst account met `makeDeveloper`).
- De API-testpagina laadt de accountmodule (de Supabase-bibliotheek alleen bij een sessie).
