import type { ReactNode } from 'react';
import { INDICATORS, closeEnough, percents, sharesOf, type Health, type IndicatorResult, type Placement } from '../../../shared/score';
import type { StationAir } from '../../data/live/luchtmeetnet';
import { formatDate, formatNumber, formatValue } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { DataTable, Detail, Spinner, StatusBadge, statusOfScore } from '../../ui/components';
import { guidelineOf } from './references';
import { useScoreSettings, useWeightText } from './useHealth';

/**
 * Per maatstaf wat gemeten is, waar, waarmee vergeleken wordt en wat dat oplevert. `fold`: ingeklapt onder de kop (op
 * het overzicht); `children` komt eronder (de toestand in eerdere jaren).
 */
export default function ScorePanel({ health, series, busy = false, fold = false, stations = [], children }: {
  health: Health; series: Partial<Record<VariableId, Series>>; busy?: boolean; fold?: boolean; stations?: StationAir[]; children?: ReactNode;
}) {
  const t = useMessages();
  const d = t.dash;
  const locale = useLocale();
  const scoreAs = useScoreAs();
  const value = (i: IndicatorResult, v: number) => {
    const variable = VARIABLES[i.variable as VariableId];
    return formatValue(v, variable.unit, variable.digits, locale);
  };
  const km = (n: number) => formatNumber(n, 1, locale);
  const place = (s: Series | undefined) => {
    const where: Placement | undefined = s?.where;
    if (!where) return '–';
    if (where.kind === 'station') return where.km ? d.placeOutside(km(where.km)) : d.placeInside;
    // Een modelcel die het gebied dekt of eraan grenst: de afstand tot het celmidden zegt dan niets.
    return closeEnough(where, s!.resolution_m) || !where.km ? d.placeGrid(where.points ?? 1) : d.placeGridFar(km(where.km));
  };
  // Waar een maatstaf gemeten is: een luchtmeetstation naast het model, of de reeks zelf.
  const placeOf = (i: IndicatorResult) => {
    if (i.stations) return d.placeWells(i.stations);
    if (INDICATORS.find((x) => x.id === i.id)?.input) {
      const station = stations.find((s) => s.variable === i.variable);
      return station ? d.placeStation(station.name, station.km ? km(station.km) : null) : '–';
    }
    return place(series[i.variable as VariableId]);
  };
  // Hoeveel elke maatstaf meeweegt, samen precies 100%.
  const settings = useScoreSettings();
  const shares = sharesOf(health.indicators, settings.weights);
  const weightText = useWeightText();
  const pct = new Map(health.indicators.map((i, n) => [i.id, percents(health.indicators.map((x) => shares.get(x.id)!))[n]]));
  const body = (
    <>
      <p className="muted">{d.scoreExplain}</p>
      {busy && <div className="panel-busy"><Spinner label={d.scoreBusy} /><span aria-hidden="true">{d.scoreBusy}…</span></div>}
      {!busy && scoreAs === 'score' && health.limited && health.average !== null && <p>{d.scoreLimited(String(Math.round(health.average)))}</p>}
      {health.window !== 'year' && <Detail><p className="muted">{d.windowNote[health.window]}</p></Detail>}
      {!busy && health.offSeason.length > 0 && (
        <p>{d.seasonNote(health.offSeason.map((v) => t.variables[v as VariableId].name.toLowerCase()).join(', '))}</p>
      )}
      {!busy && health.stale.length > 0 && (
        <p>{d.staleNote(health.window === 'day', health.stale.map((f) => `${t.variables[f.variable as VariableId].name.toLowerCase()} (${formatDate(f.until, 'day', locale)})`).join(', '))}</p>
      )}
      {!busy && health.short.length > 0 && (
        <p>{d.shortNote(health.short.map((v) => t.variables[v as VariableId].name.toLowerCase()).join(', '))}</p>
      )}
      {!busy && health.far.length > 0 && (
        <p>{d.farNote(health.far.map((f) => `${t.variables[f.variable as VariableId].name.toLowerCase()} (${km(f.km)} km)`).join(', '))}</p>
      )}
      {busy ? null : health.indicators.length === 0 ? <p className="muted">{d.scorePending}</p> : (
        <DataTable
          stack
          caption={d.scoreParts}
          rows={health.indicators}
          rowKey={(i) => i.id}
          columns={[
            { key: 'theme', label: d.theme, render: (i) => <span className="nowrap">{t.themes[i.theme]}</span> },
            {
              key: 'name', label: d.variable,
              // Waar gemeten staat eronder: zo blijven de korte kolommen op één regel.
              render: (i) => (
                <>
                  <span className="nowrap">{`${t.variables[i.variable as VariableId].name}${i.variable === 'droughtDeficit' ? ` (${health.window === 'year' ? d.annualMax : d.lastValue})` : ''}`}</span>
                  <Detail><br /><span className="muted small">{placeOf(i)}</span></Detail>
                </>
              ),
            },
            {
              key: 'value', label: d.windowColumn[health.window], align: 'right',
              render: (i) => (
                <>
                  {value(i, i.value)}
                  <br />
                  <span className="muted small">{d.untilDate(formatDate(i.until, 'day', locale))}</span>
                </>
              ),
            },
            {
              key: 'ref', label: d.comparedWith,
              render: (i) => (i.method === 'norm'
                ? d.normOf(value(i, i.reference ?? guidelineOf(i.variable as VariableId, settings.air)!.max!))
                : d.baselineOf(value(i, i.normal!), i.years!)),
            },
            {
              key: 'score', label: scoreAs === 'score' ? d.partScore : d.partStatus, align: 'right',
              render: (i) => <StatusBadge status={statusOfScore(i.score)} label={scoreAs === 'score' ? String(Math.round(i.score)) : undefined} />,
            },
            {
              key: 'share', label: d.shareColumn, align: 'right',
              render: (i) => <span className="share" data-share={pct.get(i.id)}>{formatValue(pct.get(i.id)!, '%', Number.isInteger(pct.get(i.id)!) ? 0 : 1, locale)}</span>,
            },
          ]}
        />
      )}
      {!busy && health.indicators.length > 0 && <Detail><p className="muted small">{d.shareNote(weightText)}</p></Detail>}
      {children}
    </>
  );
  if (fold) {
    return (
      <details className="section fold">
        <summary><h2 id="opbouw">{d.scoreParts}</h2></summary>
        {body}
      </details>
    );
  }
  return (
    <section className="section" aria-labelledby="opbouw">
      <h2 id="opbouw">{d.scoreParts}</h2>
      {body}
    </section>
  );
}
