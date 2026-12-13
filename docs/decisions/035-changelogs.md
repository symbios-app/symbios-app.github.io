# 035 – Changelogs op de site, met aanvrager

**Context.** Er was geen overzicht van wat er per versie veranderde, en niet terug te zien wie ergens om vroeg. De
geschiedenis (105 commits, 27-11 t/m 12-12-2026) is achteraf in 30 versies verdeeld: beta1 t/m beta7 en V1.0 t/m V3.4.

**Besluit.**
- Eén bron: `changelogs.md` (Engels) en `changelogs.nl.md` (Nederlands) in de hoofdmap. De site leest ze in op
  `/documentatie/changelogs` (voor iedereen) en `/developers/changelogs`; opmerkingen (`<!-- … -->`, met datum en bij de
  oude versies de commits) en de inleiding blijven in het bestand.
- Vanaf V3.5 staat bij elk punt wie erom vroeg. Dat is een **rol** (de developer, een gebruiker, een expert), geen naam:
  de changelogs zijn openbaar. Claude vraagt het bij elke aanpassing en raadt het nooit.
- De regels staan in `CLAUDE.md` ("Bij elke aanpassing"). Tests bewaken wat te controleren is: beide talen gelijk, de
  nieuwste versie bovenaan, een aanvrager bij elk punt, en elke bouwsteen op de componentenpagina.

**Gevolgen.** Bij versies t/m V3.4 is de aanvrager onbekend; die vullen we niet achteraf in.
