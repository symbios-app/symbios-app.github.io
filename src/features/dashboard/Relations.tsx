// Verbanden tussen meetwaarden. Op het overzicht een kort lijstje: per maatstaf die aandacht vraagt wat helpt en wat
// de komende week doet. Alleen verbanden die hier minstens matig zijn tellen mee. In de analyse alle verbanden in een tabel.
import { useMemo } from 'react';
import type { Month } from '../../../shared/monthly';
import {
  LINKS, OUTLOOK_RULES, driversOf, effectOf, evidence, expectation, linkId, outlookOf, solid,
  type Driver, type Link, type Outlook,
} from '../../../shared/relations';
import type { Health, IndicatorResult } from '../../../shared/score';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { lowerFirst, upperFirst } from '../../i18n';
import { OUTLOOK_DAYS } from '../../data/live/weather';
import type { Series, VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { DataTable, StatusBadge, statusOfScore } from '../../ui/components';
import { TONE_OF_VARIABLE, ToneChip } from '../../ui/tones';
import { monthlyOf } from './months';
import { today } from './useSources';

type All = Partial<Record<VariableId, Series>>;
type Texts = ReturnType<typeof useMessages>['relations'];
const INVOLVED = [...new Set(LINKS.flatMap((l) => [l.cause, l.effect]))] as VariableId[];

/** Maandreeksen en weekverwachtingen van alle meetwaarden die in een verband voorkomen. */
export function useRelations(series: All) {
  return useMemo(() => {
    const months: Record<string, Month[]> = {};
    const outlooks: Record<string, Outlook | null> = {};
    const now = today();
    for (const id of INVOLVED) {
      const s = series[id];
      if (!s?.points.length) continue;
      if (VARIABLES[id].frequency !== 'year') months[id] = monthlyOf(s);
      const rule = OUTLOOK_RULES[id];
      if (rule && s.outlook?.length) outlooks[id] = outlookOf(s.points, s.outlook, now, rule.summary, rule.minSpread, OUTLOOK_DAYS);
    }
    return { months, outlooks };
  }, [series]);
}

const shiftOf = (outlook: Outlook, r: Texts) => (outlook.normal !== null ? r.shift[outlook.shift] : r.shiftRecent[outlook.shift]);

const PILL_SHAPE = { better: 'M3 12 12 3M6 3h6v6', worse: 'M3 4l9 9M12 7v6H6' };

/** Eén regel per maatstaf: naam en status, wat helpt, wat de komende week doet, en de verwachting als label. */
function DriverRow({ indicator, drivers }: { indicator: IndicatorResult; drivers: Driver[] }) {
  const t = useMessages();
  const r = t.relations;
  const id = indicator.variable as VariableId;
  const name = (v: string) => t.variables[v as VariableId].name;
  const expect = expectation(drivers);
  // Wat de komende week aan de oorzaken verandert, alleen als dat helpt of tegenwerkt.
  const moving = drivers.filter((d) => d.outlook && (d.effect === 'helps' || d.effect === 'worsens')).slice(0, 2);
  return (
    <li className="driver-row">
      <ToneChip tone={TONE_OF_VARIABLE[id]} />
      <div>
        <p className="driver-name">{name(id)} <StatusBadge status={statusOfScore(indicator.score)} /></p>
        <p className="small muted">{r.helps(drivers.slice(0, 2).map((d) => r.causes[d.link.cause][d.needed!]).join(', '))}</p>
        {moving.length > 0 && (
          <p className="small">
            {r.week}:{' '}
            {moving.map((d, i) => (
              <span key={linkId(d.link)}>
                {i > 0 && ', '}
                <span className={`driver-${d.effect}`}>{lowerFirst(name(d.link.cause))} {shiftOf(d.outlook!, r)}</span>
              </span>
            ))}
          </p>
        )}
      </div>
      {(expect === 'better' || expect === 'worse') && (
        <span className={`driver-pill expect-${expect}`}>
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d={PILL_SHAPE[expect]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {r.pill[expect]}
        </span>
      )}
    </li>
  );
}

/**
 * Op het overzicht: de maatstaven die aandacht vragen (of goed zijn maar waar de komende week tegenwerkt), met alleen
 * oorzaken die hier minstens matig samenhangen. Niets te melden: geen blok.
 */
export function Drivers({ health, series, busy }: { health: Health; series: All; busy: boolean }) {
  const r = useMessages().relations;
  const { months, outlooks } = useRelations(series);
  const rows = health.indicators.flatMap((indicator) => {
    const drivers = driversOf(indicator.variable, months, outlooks).filter(solid);
    if (!drivers.length) return [];
    return statusOfScore(indicator.score) !== 'good' || expectation(drivers) === 'worse' ? [{ indicator, drivers }] : [];
  }).sort((a, b) => a.indicator.score - b.indicator.score);
  if (busy || rows.length === 0) return null;
  return (
    <section className="section" aria-labelledby="meespelen">
      <h2 id="meespelen">{r.title}</h2>
      <ul className="card driver-rows">
        {rows.map((row) => <DriverRow key={row.indicator.id} {...row} />)}
      </ul>
    </section>
  );
}

/** In de analyse: elk verband, hoe sterk het hier is en wat de verwachting voor de oorzaak zegt. */
export function RelationTable({ series }: { series: All }) {
  const t = useMessages();
  const r = t.relations;
  const locale = useLocale();
  const { months, outlooks } = useRelations(series);
  const rows = useMemo(() => LINKS.filter((l) => series[l.cause as VariableId]?.points.length && series[l.effect as VariableId]?.points.length)
    .map((link) => ({ link, found: evidence(months[link.cause], months[link.effect], link), outlook: outlooks[link.cause] ?? null })), [series, months, outlooks]);
  const name = (id: string) => t.variables[id as VariableId].name;
  const move = (link: Link) => {
    const up = link.sign > 0;
    return r.moveOf[link.effect]?.[up ? 'up' : 'down'] ?? r.move[up ? 'up' : 'down'];
  };
  return (
    <section className="section" aria-labelledby="alle-verbanden">
      <h2 id="alle-verbanden">{r.tableTitle}</h2>
      <DataTable
        stack
        caption={r.tableTitle}
        rows={rows}
        rowKey={(row) => linkId(row.link)}
        columns={[
          {
            key: 'link', label: `${r.cause} → ${r.effectColumn}`,
            render: ({ link }) => (
              <>
                <strong>{name(link.cause)} → {name(link.effect)}</strong>
                <br /><span className="muted small">{r.more(name(link.cause), name(link.effect), move(link))}</span>
              </>
            ),
          },
          {
            key: 'here', label: r.here,
            render: ({ link, found }) => (!found ? (link.kind === 'definition' ? r.definition : '–')
              : <span className="nowrap">{`${found.agrees || found.strength === 'none' ? r.strength[found.strength] : r.against} (r = ${formatNumber(found.r, 2, locale)})`}</span>),
          },
          {
            key: 'next', label: r.next,
            render: ({ link, outlook }) => {
              if (!outlook) return '–';
              const effect = effectOf(link, outlook);
              return <>{upperFirst(shiftOf(outlook, r))}{effect && effect !== 'none' && <><br /><span className={`driver-effect driver-${effect}`}>{r.effect[effect]}</span></>}</>;
            },
          },
        ]}
      />
    </section>
  );
}
