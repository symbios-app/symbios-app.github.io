import { aggregate, previousPeriod, stepDays, stepFor, usableStep, within, type Period } from '../../../shared/aggregate';
import { daysBetween } from '../../../shared/dates';
import { freshness } from '../../../shared/fresh';
import { fewObservations } from '../../../shared/richness';
import { mean, trendOf, valueScore } from '../../../shared/score';
import { depthToLevel } from '../../../shared/units';
import Sparkline from '../../charts/Sparkline';
import { differenceUnit, formatDate, formatNumber, formatValue, shownAs, unitText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Point, Series } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { KpiTile, statusOfScore, type Trend } from '../../ui/components';
import { TONE_OF_VARIABLE } from '../../ui/tones';
import { useGuideline } from './references';
import { useShownSeries } from './shownSeries';
import { today } from './useSources';

/** Samenvatting van een meetwaarde in de periode, vergeleken met de even lange periode ervoor. */
export function summarise(series: Series, period: Period) {
  const variable = VARIABLES[series.variable];
  const value = (p: Period) => {
    const points = within(series.points, p).filter((x) => x.status !== 'suspect').map((x) => x.value);
    if (!points.length) return null;
    return variable.aggregate === 'sum' ? points.reduce((a, b) => a + b, 0) : mean(points);
  };
  const current = value(period);
  const earlier = previousPeriod(period);
  // Alleen vergelijken als de eerdere periode volledig gemeten kon zijn.
  const before = series.points.length && earlier.from >= series.points[0].observed_at ? value(earlier) : null;
  let trend: Trend | undefined;
  if (current !== null && before !== null) {
    trend = trendOf(current, before, Math.max(Math.abs(before) * 0.02, 10 ** -variable.digits)) ?? undefined;
  }
  return { value: current, previous: before, change: current !== null && before !== null ? current - before : null, trend };
}

/** Bij soorten per jaar: het geschatte aantal (Chao1) als het gemelde aantal duidelijk onvolledig is, anders null. */
export function incompleteEstimate(series: Series | undefined, at: Point | undefined): number | null {
  const estimate = at && series?.estimate?.find((e) => e.observed_at === at.observed_at)?.value;
  return at && estimate !== undefined && fewObservations({ species: at.value, estimate }) ? estimate : null;
}

/** Met `onSelect` kiest de tegel de grafiek eronder (zie KpiTile). */
export default function VariableTile({ series: given, period, onSelect, selected, controls }: {
  series: Series; period: Period; onSelect?: () => void; selected?: boolean; controls?: string;
}) {
  const { series } = useShownSeries(given);
  const t = useMessages();
  const locale = useLocale();
  const variable = VARIABLES[series.variable];
  // Een jaarwaarde laat zich niet per week of maand samenvatten: dan het laatste jaar tonen.
  const yearly = variable.frequency === 'year';
  const latest = series.points.at(-1);
  // Dagwaarden tellen alleen als de nieuwste meting actueel is (hoogstens een week oud); anders geen getal,
  // maar rustig de datum van de laatste meting. Maand- en jaarwaarden (waarnemingen) lopen per definitie achter.
  const current = variable.frequency !== 'day' || freshness(series.points, today()).fresh;
  // Samenvatten op de reeks van de bron (grondwater als diepte): de marge voor "gelijk" is een deel van de waarde, en bij
  // een stand van 25 m NAP zou alles gelijk lijken. Pas daarna naar NAP (Instellingen → Eenheden).
  const summary = !current ? { value: null, change: null, trend: undefined } : yearly
    ? { value: latest?.value ?? null, change: null, trend: undefined }
    : summarise(given, variable.frequency === 'month' ? { from: `${period.from.slice(0, 7)}-01`, to: period.to } : period);
  const { change, trend } = summary;
  const value = summary.value !== null && series.unit === 'm NAP' && given.ground !== undefined ? depthToLevel(given.ground, summary.value) : summary.value;
  const step = variable.frequency === 'year' ? 'year' : usableStep(stepFor(period), period, variable.frequency);
  // Het lijntje breekt bij gaten (meer dan 2,5 stappen zonder meting), net als de grote grafiek.
  const buckets = current ? aggregate(yearly ? series.points : within(series.points, period), step, variable.aggregate) : [];
  const spark = buckets.flatMap((b, i) => (i > 0 && daysBetween(buckets[i - 1].date, b.date) > stepDays(step) * 2.5 ? [null, b.value] : [b.value]));
  const guideline = useGuideline(series.variable);
  // De grondwaterstand staat als diepte onder maaiveld: een groter getal is een lager grondwater. Het trendlabel gaat over
  // het grondwater zelf ("Daalt -0,08 m" als het dieper wegzakt), anders leest "Stijgt" als nattere grond.
  const depth = given.unit === 'm -mv';
  const shownTrend: Trend | undefined = depth && trend ? ({ up: 'down', down: 'up', flat: 'flat' } as const)[trend] : trend;
  const shownChange = depth && change !== null ? -change : change;
  const few = yearly ? incompleteEstimate(series, latest) : null;

  return (
    <KpiTile
      label={yearly && latest ? `${t.variables[series.variable].name} (${latest.observed_at.slice(0, 4)})` : t.variables[series.variable].name}
      value={value === null ? '–' : ((s) => formatNumber(s.value, s.digits, locale))(shownAs(value, series.unit, variable.digits))}
      unit={unitText(series.unit, locale)}
      trend={shownTrend}
      trendDetail={shownTrend && shownChange !== null ? formatValue(shownChange, differenceUnit(series.unit), variable.digits, locale, { sign: true }) : undefined}
      status={guideline && value !== null ? statusOfScore(valueScore(value, guideline)) : undefined}
      tone={TONE_OF_VARIABLE[series.variable]}
      onSelect={onSelect}
      selected={selected}
      controls={controls}
    >
      {!current && latest && <span className="muted small">{t.dash.lastMeasured(formatDate(latest.observed_at, 'day', locale))}</span>}
      {few !== null && <span className="muted small">{t.dash.fewRecords(formatNumber(few, 0, locale))}</span>}
      <Sparkline values={spark} />
    </KpiTile>
  );
}
