// Verbanden tussen meetwaarden. Op het overzicht: per maatstaf die niet goed scoort wat helpt, hoe sterk dat hier is
// en wat de weersverwachting voor de komende week doet. In de analyse: alle verbanden in één tabel.
import { useMemo } from 'react';
import type { Month } from '../../../shared/monthly';
import {
  LINKS, OUTLOOK_RULES, driversOf, effectOf, evidence, expectation, linkId, outlookOf,
  type Driver, type Evidence, type Expectation, type Link, type Outlook,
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

function useFormat() {
  const locale = useLocale();
  return (id: string, value: number) => {
    const variable = VARIABLES[id as VariableId];
    const signed = id === 'waterBalance' && value > 0 ? '+' : '';
    return `${signed}${formatNumber(value, variable.digits, locale)}${variable.unit ? ` ${variable.unit}` : ''}`;
  };
}

/** De toets in de eigen gegevens, als zin. */
function EvidenceText({ link, found }: { link: Link; found: Evidence | null }) {
  const r = useMessages().relations;
  const locale = useLocale();
  if (link.kind === 'definition') return null;
  if (!found) return <>{r.evidence.missing}</>;
  const value = formatNumber(found.r, 2, locale);
  if (found.strength === 'none') return <>{r.evidence.none(found.n)}</>;
  if (!found.agrees) return <>{r.evidence.against(value)}</>;
  return <>{r.evidence[found.strength](value, found.n)}</>;
}

/** De verwachting van een oorzaak, met gewoonlijk en de afgelopen dagen erbij. */
function OutlookText({ id, outlook }: { id: string; outlook: Outlook }) {
  const r = useMessages().relations;
  const show = useFormat();
  // Eén vergelijking is genoeg: gewoonlijk, en anders de afgelopen dagen. Bij "zoals gewoonlijk" geen getal erbij.
  const context = outlook.shift === 'usual' ? ''
    : outlook.normal !== null ? r.normalWas(show(id, outlook.normal))
      : outlook.last !== null ? r.lastWas(outlook.days, show(id, outlook.last)) : '';
  const shift = outlook.normal !== null ? r.shift[outlook.shift] : r.shiftRecent[outlook.shift];
  return <>{r.outlook(outlook.days, show(id, outlook.next))}, {shift}{context && ` (${context})`}.</>;
}

function DriverItem({ driver }: { driver: Driver }) {
  const t = useMessages();
  const r = t.relations;
  const { link, outlook, effect } = driver;
  const want = driver.needed;
  const phrase = want ? r.causes[link.cause]?.[want] : null;
  return (
    <li className="driver">
      <span className={`driver-arrow${want === 'down' ? ' down' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14"><path d="M8 13V3M4 7l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </span>
      <div>
        <strong>{phrase ? upperFirst(phrase) : t.variables[link.cause as VariableId].name}</strong>
        {link.kind === 'definition' && <span className="tag driver-tag">{r.definition}</span>}
        <p className="muted small">{r.why[linkId(link)]} <EvidenceText link={link} found={driver.evidence} /></p>
        <p className="small">
          {outlook ? <OutlookText id={link.cause} outlook={outlook} /> : <span className="muted">{r.noOutlook}</span>}
          {effect && effect !== 'none' && <> <span className={`driver-effect driver-${effect}`}>{r.effect[effect]}</span></>}
        </p>
      </div>
    </li>
  );
}

const EXPECT_SHAPE: Record<Exclude<Expectation, null>, string> = {
  better: 'M3 12 12 3M6 3h6v6',
  worse: 'M3 4l9 9M12 7v6H6',
  mixed: 'M2 8h11M9 4l4 4-4 4',
};

function DriverCard({ indicator, drivers, watch }: { indicator: IndicatorResult; drivers: Driver[]; watch: boolean }) {
  const t = useMessages();
  const r = t.relations;
  const d = t.dash;
  const show = useFormat();
  const id = indicator.variable as VariableId;
  const name = t.variables[id].name;
  // Alleen oorzaken die iets uitmaken voor de natuur, en geen die hier de andere kant op wijzen.
  const useful = drivers.filter((x) => x.needed && !(x.evidence && !x.evidence.agrees && x.link.kind !== 'definition'));
  const top = useful[0];
  const expect = expectation(drivers);
  const compared = indicator.method === 'norm' ? d.normOf(show(id, indicator.reference ?? 0)) : d.baselineOf(show(id, indicator.normal ?? 0), indicator.years ?? 0);
  return (
    <article className="card driver-card">
      <header className="driver-head">
        <ToneChip tone={TONE_OF_VARIABLE[id]} />
        <h3>{name}</h3>
      </header>
      <div className="driver-now">
        <StatusBadge status={statusOfScore(indicator.score)} />
        <p className="small">{r.now(show(id, indicator.value), lowerFirst(compared))}</p>
      </div>
      {watch && <p className="small driver-watch">{r.watch}</p>}
      {top && <p className="driver-remedy">{r.remedy(name, r.causes[top.link.cause][top.needed!])}</p>}
      {useful.length > 0 && (
        <>
          <h4 className="driver-sub">{r.helps}</h4>
          <ul className="drivers-list">{useful.slice(0, 3).map((x) => <DriverItem key={linkId(x.link)} driver={x} />)}</ul>
        </>
      )}
      {expect && expect !== 'mixed' && (
        <p className={`driver-expect expect-${expect}`}>
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d={EXPECT_SHAPE[expect]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {r.expect[expect](name)}
        </p>
      )}
    </article>
  );
}

/** Op het overzicht: wat helpt bij de maatstaven die niet goed scoren, en een waarschuwing als de week tegenwerkt. */
export function Drivers({ health, series, busy }: { health: Health; series: All; busy: boolean }) {
  const r = useMessages().relations;
  const { months, outlooks } = useRelations(series);
  const cards = health.indicators.flatMap((indicator) => {
    const drivers = driversOf(indicator.variable, months, outlooks);
    const status = statusOfScore(indicator.score);
    const watch = status === 'good' && expectation(drivers) === 'worse';
    // Alleen een kaart als er iets te zeggen is: een oorzaak die hier klopt.
    const useful = drivers.some((x) => x.needed && !(x.evidence && !x.evidence.agrees && x.link.kind !== 'definition'));
    return (status !== 'good' || watch) && useful ? [{ indicator, drivers, watch }] : [];
  }).sort((a, b) => a.indicator.score - b.indicator.score);
  if (busy || cards.length === 0) return null;
  return (
    <section className="section" aria-labelledby="meespelen">
      <h2 id="meespelen">{r.title}</h2>
      <div className="grid drivers">
        {cards.map((c) => <DriverCard key={c.indicator.id} {...c} />)}
      </div>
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
                <br /><span className="muted small">{r.more(name(link.cause), name(link.effect), move(link))}. {r.why[linkId(link)]}</span>
              </>
            ),
          },
          {
            key: 'here', label: r.here,
            render: ({ link, found }) => (link.kind === 'definition' ? r.definition
              : !found ? '–'
                : <span className="nowrap">{`${found.agrees || found.strength === 'none' ? r.strength[found.strength] : r.against} (r = ${formatNumber(found.r, 2, locale)})`}</span>),
          },
          {
            key: 'next', label: r.next,
            render: ({ link, outlook }) => {
              if (!outlook) return '–';
              const shift = outlook.normal !== null ? r.shift[outlook.shift] : r.shiftRecent[outlook.shift];
              const effect = effectOf(link, outlook);
              return <>{upperFirst(shift)}{effect && effect !== 'none' && <><br /><span className={`driver-effect driver-${effect}`}>{r.effect[effect]}</span></>}</>;
            },
          },
        ]}
      />
    </section>
  );
}
