// Verbanden tussen meetwaarden. Op het overzicht een kort lijstje: per maatstaf die aandacht vraagt (of slechter wordt)
// wat de volgende periode van dezelfde lengte als de score waarschijnlijk brengt, en welke oorzaken daarin veranderen
// (shared/prospect.ts). Alleen verbanden die hier minstens matig zijn tellen mee. In de analyse alle verbanden in een tabel.
import { useMemo } from 'react';
import { addDays } from '../../../shared/dates';
import type { Month } from '../../../shared/monthly';
import { fromMonths, fromOutlook, monthForecast, moveOf, prospect, type Expected, type Prospect } from '../../../shared/prospect';
import { LINKS, driversOf, effectOf, evidence, expectation, linkId, solid, type Driver, type Link, type Move } from '../../../shared/relations';
import {
  INDICATORS, summaryFor, withReference, type Health, type IndicatorResult, type ScoreWindow, type Summary,
} from '../../../shared/score';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import { upperFirst } from '../../i18n';
import type { Series, VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { DataTable, StatusBadge, statusOfScore } from '../../ui/components';
import { TONE_OF_VARIABLE, ToneChip } from '../../ui/tones';
import { monthlyOf } from './months';
import type { PlaceReferences } from './references';
import { today } from './useSources';

type All = Partial<Record<VariableId, Series>>;
const INVOLVED = [...new Set(LINKS.flatMap((l) => [l.cause, l.effect]))] as VariableId[];
/** Kan onder nul (geen ondergrens voor de voorspelling). */
const SIGNED: VariableId[] = ['temperature', 'soilTemperature', 'maxTemperature', 'waterBalance'];
/** Kleinste verandering die telt, per dag in de eenheid van de reeks (het neerslagtekort als stand). */
const MIN_STEP: Partial<Record<VariableId, number>> = {
  precipitation: 0.5, evaporation: 0.2, waterBalance: 0.5, droughtDeficit: 5, temperature: 1, maxTemperature: 1,
  humidity: 3, wind: 2, soilMoisture: 1, deepSoilMoisture: 1, fireRisk: 1,
};
/** Een opgeteld tekort vat je samen met de stand aan het eind, de rest met het gemiddelde. */
const summaryOf = (id: VariableId): Summary => (id === 'droughtDeficit' ? 'last' : 'mean');

/** Maandreeksen van alle meetwaarden die in een verband voorkomen (voor de toets). */
export function useRelations(series: All) {
  return useMemo(() => {
    const months: Record<string, Month[]> = {};
    for (const id of INVOLVED) {
      const s = series[id];
      if (s?.points.length && VARIABLES[id].frequency !== 'year') months[id] = monthlyOf(s);
    }
    return { months };
  }, [series]);
}

/** De verwachte waarde van een meetwaarde over de volgende periode, met een geheugen per reeks. */
function useExpected(series: All) {
  return useMemo(() => {
    const memo = new Map<string, Expected | null>();
    const now = today();
    return (id: VariableId, until: string, window: ScoreWindow, summary: Summary) => {
      const key = `${id}|${until}|${window}|${summary}`;
      if (memo.has(key)) return memo.get(key)!;
      const s = series[id];
      let result: Expected | null = null;
      if (s?.points.length) {
        const { aggregate } = VARIABLES[id];
        result = fromOutlook(s.outlook ?? [], until, window, summary)
          ?? fromMonths(monthForecast(s.points, s.outlook ?? [], aggregate, monthlyOf(s), now, until, window, SIGNED.includes(id) ? undefined : 0),
            aggregate, until, window, summary);
      }
      memo.set(key, result);
      return result;
    };
  }, [series]);
}

/** Waar het venster van een reeks eindigt: gisteren, of eerder als de reeks achterloopt. */
const untilOf = (s: Series, last: string) => {
  const latest = s.points.at(-1)!.observed_at;
  return latest < last ? latest : last;
};

type Row = { result: IndicatorResult; ahead: Prospect | null; drivers: Driver[] };
const PILL_SHAPE = { better: 'M3 12 12 3M6 3h6v6', worse: 'M3 4l9 9M12 7v6H6' };

/** Eén regel per maatstaf: nu en straks, welke oorzaken veranderen, en beter of slechter als label. */
function DriverRow({ result, ahead, drivers, window }: Row & { window: ScoreWindow }) {
  const t = useMessages();
  const r = t.relations;
  const locale = useLocale();
  const scoreAs = useScoreAs();
  const id = result.variable as VariableId;
  const variable = VARIABLES[id];
  const name = (v: string) => t.variables[v as VariableId].name;
  const value = (v: number) => `${formatNumber(v, variable.digits, locale)}${variable.unit ? ` ${variable.unit}` : ''}`;
  const moving = drivers.filter((d) => d.effect === 'helps' || d.effect === 'worsens').slice(0, 2);
  const expect = ahead ? (ahead.change === 'same' ? null : ahead.change) : expectation(drivers);
  const versus = !ahead ? '' : ahead.normal !== undefined ? ` (${r.usual} ${value(ahead.normal)})`
    : ahead.reference !== undefined ? ` (${r.limit} ${value(ahead.reference)})` : '';
  return (
    <li className="driver-row">
      <ToneChip tone={TONE_OF_VARIABLE[id]} />
      <div>
        <p className="driver-name">{name(id)} <StatusBadge status={statusOfScore(result.score)} /></p>
        {ahead && (
          <p className="small num">
            {scoreAs === 'value'
              ? `${r.now} ${value(ahead.now)} → ${r.next[window].toLowerCase()} ≈ ${value(ahead.next)}${versus}`
              : `${r.scoreNow} ${Math.round(ahead.score)} → ${r.next[window].toLowerCase()} ≈ ${Math.round(ahead.nextScore)}`}
          </p>
        )}
        {moving.length > 0 ? (
          <p className="small">
            {moving.map((d, i) => (
              <span key={linkId(d.link)}>
                {i > 0 && ', '}
                <span className={`driver-${d.effect}`}>{(i === 0 ? upperFirst : (s: string) => s)(r.causes[d.link.cause][d.move as 'up' | 'down'])}</span>
              </span>
            ))}
            {' '}{r.than[window]}
          </p>
        ) : !ahead && drivers.length > 0 && (
          <p className="small muted">{r.helps(drivers.slice(0, 2).map((d) => r.causes[d.link.cause][d.needed!]).join(', '))}</p>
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
 * Op het overzicht: de maatstaven die aandacht vragen of die de volgende periode slechter worden, met wat ze dan
 * waarschijnlijk zijn en welke oorzaken (hier minstens matig verbonden) veranderen. Niets te melden: geen blok.
 */
export function Drivers({ health, series, busy, references = {}, latitude = 0 }: {
  health: Health; series: All; busy: boolean; references?: PlaceReferences; latitude?: number;
}) {
  const r = useMessages().relations;
  const { months } = useRelations(series);
  const expected = useExpected(series);
  const window = health.window;
  const rows = useMemo(() => {
    if (busy) return [];
    const last = addDays(today(), -1);
    return health.indicators.flatMap((result): Row[] => {
      const id = result.variable as VariableId;
      const indicator = withReference(INDICATORS.find((i) => i.id === result.id)!, references);
      const ahead = prospect(indicator, result, series[id]?.points ?? [], expected(id, result.until, window, summaryFor(indicator, window)), window, latitude);
      // Wat de oorzaken die hier minstens matig samenhangen in dezelfde periode doen, ten opzichte van nu.
      const moves: Record<string, Move | null> = {};
      for (const d of driversOf(result.variable, months, {}).filter(solid)) {
        const cause = d.link.cause as VariableId;
        const s = series[cause];
        if (!s?.points.length) continue;
        const until = untilOf(s, last);
        moves[cause] = moveOf(s.points, until, window, summaryOf(cause), expected(cause, until, window, summaryOf(cause)), MIN_STEP[cause]);
      }
      const drivers = driversOf(result.variable, months, moves).filter(solid);
      const worse = ahead ? ahead.change === 'worse' : expectation(drivers) === 'worse';
      return statusOfScore(result.score) !== 'good' || worse ? [{ result, ahead, drivers }] : [];
    }).sort((a, b) => a.result.score - b.result.score);
  }, [busy, health, series, months, expected, references, latitude, window]);
  if (rows.length === 0) return null;
  return (
    <section className="section" aria-labelledby="meespelen">
      <h2 id="meespelen">{r.title}</h2>
      <ul className="card driver-rows">
        {rows.map((row) => <DriverRow key={row.result.id} {...row} window={window} />)}
      </ul>
    </section>
  );
}

/** In de analyse: elk verband, hoe sterk het hier is en wat de oorzaak de komende week doet ten opzichte van de afgelopen. */
export function RelationTable({ series }: { series: All }) {
  const t = useMessages();
  const r = t.relations;
  const locale = useLocale();
  const { months } = useRelations(series);
  const rows = useMemo(() => {
    const last = addDays(today(), -1);
    const moveOfCause = (id: VariableId) => {
      const s = series[id];
      if (!s?.points.length || !s.outlook?.length) return null;
      const until = untilOf(s, last);
      return moveOf(s.points, until, 'week', summaryOf(id), fromOutlook(s.outlook, until, 'week', summaryOf(id)), MIN_STEP[id]);
    };
    return LINKS.filter((l) => series[l.cause as VariableId]?.points.length && series[l.effect as VariableId]?.points.length)
      .map((link) => ({ link, found: evidence(months[link.cause], months[link.effect], link), move: moveOfCause(link.cause as VariableId) }));
  }, [series, months]);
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
            key: 'next', label: r.next.week,
            render: ({ link, move: m }) => {
              if (!m) return '–';
              const effect = effectOf(link, m);
              return <>{r.weekMove[m]}{effect && effect !== 'none' && <><br /><span className={`driver-effect driver-${effect}`}>{r.effect[effect]}</span></>}</>;
            },
          },
        ]}
      />
    </section>
  );
}
