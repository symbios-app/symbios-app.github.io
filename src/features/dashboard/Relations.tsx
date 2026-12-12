// Verbanden tussen meetwaarden. Op het overzicht één zin per maatstaf die aandacht vraagt (of slechter wordt): of
// hij de volgende periode van dezelfde lengte als de score waarschijnlijk verbetert, en waardoor. De verbanden en hun
// vertraging komen uit de gegevens van deze plek (shared/lagged.ts, shared/relations.ts). In de analyse alle verbanden
// in een tabel. Zie docs/decisions/025-verbanden-per-plek.md.
import { useMemo } from 'react';
import { strength } from '../../../shared/analysis';
import { addDays } from '../../../shared/dates';
import { anomalies, type Anomalies } from '../../../shared/lagged';
import { fromMonths, fromOutlook, monthForecast, moveOf, prospect, type Expected } from '../../../shared/prospect';
import {
  LINKS, effectOf, linkId, relationsHere, verdictOf, viaRelations, type AnomaliesOf, type Found, type Link, type Reason, type Verdict,
} from '../../../shared/relations';
import {
  INDICATORS, WINDOW_DAYS, summaryFor, withReference, type Health, type IndicatorResult, type ScoreWindow, type Summary,
} from '../../../shared/score';
import { formatNumber, formatValue } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { DataTable, StatusBadge, statusOfScore } from '../../ui/components';
import { TONE_OF_VARIABLE, ToneChip } from '../../ui/tones';
import { monthlyOf } from './months';
import type { PlaceReferences } from './references';
import { useDefaults } from '../../data/local';
import { today } from './useSources';

type All = Partial<Record<VariableId, Series>>;
/** Kan onder nul (geen ondergrens voor de voorspelling). */
const SIGNED: VariableId[] = ['temperature', 'soilTemperature', 'maxTemperature', 'minTemperature', 'waterBalance'];
/** Kleinste verandering die telt, per dag in de eenheid van de reeks (het neerslagtekort als stand). */
const MIN_STEP: Partial<Record<VariableId, number>> = {
  precipitation: 0.5, evaporation: 0.2, waterBalance: 0.5, droughtDeficit: 5, temperature: 1, maxTemperature: 1,
  humidity: 3, wind: 2, soilMoisture: 1, deepSoilMoisture: 1, fireRisk: 1,
};
/** Een opgeteld tekort vat je samen met de stand aan het eind, de rest met het gemiddelde. */
const summaryOf = (id: VariableId): Summary => (id === 'droughtDeficit' ? 'last' : 'mean');

/**
 * Bewaard per reeks (zolang het dezelfde reeks is) en per venster: komt er een bron bij, dan hoeven de andere reeksen
 * niet opnieuw (±6 ms per reeks over tien jaar).
 */
const anomalyMemo = new WeakMap<Series, Map<string, Anomalies | null>>();

/**
 * Vensters zonder seizoen per meetwaarde, voor één vensterlengte; eenmaal berekend per reeks. Een maatstaf van de
 * score wordt samengevat zoals de score (het neerslagtekort als stand), en de weersverwachting loopt erin door.
 */
function useAnomalies(series: All, window: ScoreWindow): AnomaliesOf {
  return useMemo(() => {
    const len = WINDOW_DAYS[window];
    return (id: string) => {
      const s = series[id as VariableId];
      if (!s?.points.length || VARIABLES[id as VariableId].frequency !== 'day') return null;
      const indicator = INDICATORS.find((i) => i.variable === id);
      const summary = indicator ? summaryFor(indicator, window) : summaryOf(id as VariableId);
      const key = `${len}:${summary}:${indicator?.sparse ? 1 : 0}`;
      let memo = anomalyMemo.get(s);
      if (!memo) anomalyMemo.set(s, (memo = new Map()));
      if (!memo.has(key)) memo.set(key, anomalies(s.points, s.outlook ?? [], len, summary, indicator?.sparse));
      return memo.get(key)!;
    };
  }, [series, window]);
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

type Row = { result: IndicatorResult; verdict: Verdict | null };
const ARROW = { better: 'M3 12 12 3M6 3h6v6', worse: 'M3 4l9 9M12 7v6H6' };

/** "Verbetert waarschijnlijk komende week, omdat er meer wind verwacht wordt." */
function useSentence() {
  const r = useMessages().relations;
  return (verdict: Verdict, window: ScoreWindow) => {
    const when = r.next[window].toLowerCase();
    const reason = (x: Reason) => (x.lag === 0
      ? `, ${r.because} ${r.changes[x.link.cause][x.cause]}`
      : `, ${r.because} ${r.was[x.link.cause][x.cause]} (${r.after[x.lag]})`);
    return `${r.verdict[verdict.change](when)}${verdict.reason ? reason(verdict.reason) : ''}.`;
  };
}

/** Eén regel per maatstaf: de stand nu, of hij verbetert en waardoor, en de verwachte waarde. */
function DriverRow({ result, verdict, window }: Row & { window: ScoreWindow }) {
  const t = useMessages();
  const r = t.relations;
  const locale = useLocale();
  const scoreAs = useScoreAs();
  const sentence = useSentence();
  const id = result.variable as VariableId;
  const variable = VARIABLES[id];
  const value = (v: number) => formatValue(v, variable.unit, variable.digits, locale);
  const ahead = verdict?.prospect;
  const versus = !ahead ? '' : ahead.normal !== undefined ? ` (${r.usual} ${value(ahead.normal)})`
    : ahead.reference !== undefined ? ` (${r.limit} ${value(ahead.reference)})` : '';
  const change = verdict?.change;
  return (
    <li className="driver-row">
      <ToneChip tone={TONE_OF_VARIABLE[id]} />
      <div>
        <p className="driver-name">{t.variables[id].name} <StatusBadge status={statusOfScore(result.score)} /></p>
        {verdict && (
          <p className="driver-verdict">
            {(change === 'better' || change === 'worse') && (
              <svg className={change === 'better' ? 'driver-helps' : 'driver-worsens'} viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                <path d={ARROW[change]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            {sentence(verdict, window)}
          </p>
        )}
        {!ahead && <p className="small num muted">{`${r.now} ${value(result.value)}`}</p>}
        {ahead && (
          <p className="small num muted">
            {scoreAs === 'value'
              ? `${r.now} ${value(ahead.now)} → ${r.next[window].toLowerCase()} ≈ ${value(ahead.next)}${versus}`
              : `${r.scoreNow} ${Math.round(ahead.score)} → ${r.next[window].toLowerCase()} ≈ ${Math.round(ahead.nextScore)}`}
          </p>
        )}
      </div>
    </li>
  );
}

/**
 * Op het overzicht: de maatstaven die aandacht vragen of die de volgende periode slechter worden. Per maatstaf de
 * verwachting (eigen weersverwachting, anders via het duidelijkste verband op deze plek, anders de maandvoorspelling).
 * Niets te melden: geen blok.
 */
export function Drivers({ health, series, busy, references = {}, latitude = 0 }: {
  health: Health; series: All; busy: boolean; references?: PlaceReferences; latitude?: number;
}) {
  const r = useMessages().relations;
  const window = health.window;
  // Dezelfde luchtgrenzen als de score (Instellingen → Score).
  const { air } = useDefaults();
  const of = useAnomalies(series, window);
  const expected = useExpected(series);
  const rows = useMemo(() => {
    if (busy) return [];
    const len = WINDOW_DAYS[window];
    const found = health.indicators.flatMap((result): Row[] => {
      // Een thema dat niet meetelt (Instellingen → Score) speelt ook hier niet mee.
      if (!health.weights[result.theme]) return [];
      const id = result.variable as VariableId;
      const base = INDICATORS.find((i) => i.id === result.id)!;
      // Alleen recente gegevens (brandhaarden) of een meetstation naast het model: geen eigen verwachting, wel de stand.
      if (base.input) return statusOfScore(result.score) !== 'good' ? [{ result, verdict: null }] : [];
      const indicator = withReference(base, references, air);
      const points = series[id]?.points ?? [];
      const own = prospect(indicator, result, points, expected(id, result.until, window, summaryFor(indicator, window)), window, latitude);
      // Een jaar is te lang voor verbanden van dagen tot een maand: dan alleen de eigen voorspelling.
      const via = window === 'year' ? null : viaRelations(id, result.until, len, relationsHere(id, of, len), of);
      const related = via ? prospect(indicator, result, points, { value: via.value, via: 'relation' }, window, latitude) : null;
      const verdict = verdictOf(id, own, related, via);
      return statusOfScore(result.score) !== 'good' || verdict?.change === 'worse' ? [{ result, verdict }] : [];
    });
    // Eén regel per stof: het model met zijn verwachting gaat voor het meetstation.
    return found.filter((row) => !found.some((other) => other !== row && other.result.variable === row.result.variable && !!other.verdict && !row.verdict))
      .filter((row, i, rows) => rows.findIndex((other) => other.result.variable === row.result.variable) === i)
      .sort((a, b) => a.result.score - b.result.score);
  }, [busy, health, series, of, expected, references, latitude, window, air]);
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

/** In de analyse: elk verband, of en na hoeveel tijd het hier te zien is, en wat de oorzaak de komende week doet. */
export function RelationTable({ series }: { series: All }) {
  const t = useMessages();
  const r = t.relations;
  const locale = useLocale();
  const of = useAnomalies(series, 'week');
  const rows = useMemo(() => {
    const last = addDays(today(), -1);
    const moveOfCause = (id: VariableId) => {
      const s = series[id];
      if (!s?.points.length || !s.outlook?.length) return null;
      const until = untilOf(s, last);
      return moveOf(s.points, until, 'week', summaryOf(id), fromOutlook(s.outlook, until, 'week', summaryOf(id)), MIN_STEP[id]);
    };
    const effects = [...new Set(LINKS.map((l) => l.effect))].filter((id) => series[id as VariableId]?.points.length);
    return effects.flatMap((effect) => relationsHere(effect, of, WINDOW_DAYS.week))
      .filter(({ link }) => series[link.cause as VariableId]?.points.length)
      .map((found) => ({ ...found, move: moveOfCause(found.link.cause as VariableId) }));
  }, [series, of]);
  const name = (id: string) => t.variables[id as VariableId].name;
  const move = (link: Link) => {
    const up = link.sign > 0;
    return r.moveOf[link.effect]?.[up ? 'up' : 'down'] ?? r.move[up ? 'up' : 'down'];
  };
  const here = ({ link, found, against, untested }: Found) => {
    const best = found[0];
    if (best) return `${r.strength[strength(best.r)]}, ${r.lag[best.lag]} (r = ${formatNumber(best.r, 2, locale)})`;
    if (against) return r.against;
    if (untested) return link.kind === 'definition' ? r.definition : r.untested;
    return r.strength.none;
  };
  return (
    <section className="section" aria-labelledby="alle-verbanden">
      <h2 id="alle-verbanden">{r.tableTitle}</h2>
      <p className="muted small">{r.tableNote}</p>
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
          { key: 'here', label: r.here, render: (row) => <span className="nowrap">{here(row)}</span> },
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
