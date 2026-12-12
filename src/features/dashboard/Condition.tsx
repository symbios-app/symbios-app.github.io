// De toestand als echte meetwaarden (standaard) of als score van 0 tot 100 (Instellingen). Voor de kopkaart, het
// rapport en de themategels; zie docs/decisions/021-score-en-vooruitkijken.md.
import type { ReactNode } from 'react';
import { INDICATORS, type Health, type IndicatorResult, type ScoreTheme } from '../../../shared/score';
import { formatNumber, formatValue, shownAs, unitText } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { Series, VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { StaffGauge, StatusBadge, TrendLabel, statusOfScore } from '../../ui/components';

/** Een opsomming in de taal van de lezer: "water, bodem en lucht". */
export const listOf = (items: string[], locale: string) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);

/** Welke thema's de toestand omlaag halen en welke goed zijn; niets als alles goed is (dat zegt de kop al). */
function useReason(health: Health) {
  const t = useMessages();
  const locale = useLocale();
  const scoreAs = useScoreAs();
  // Alleen thema's die meetellen (Instellingen → Score: gewicht 0 telt niet mee).
  const judged = health.themes.filter((x): x is { theme: ScoreTheme; score: number } => x.score !== null && health.weights[x.theme] > 0);
  const bad = judged.filter((x) => statusOfScore(x.score) !== 'good').sort((a, b) => a.score - b.score);
  if (!bad.length) return null;
  const good = judged.filter((x) => statusOfScore(x.score) === 'good');
  const name = (x: { theme: ScoreTheme; score: number }) => (scoreAs === 'score' ? `${t.dash.themeShort[x.theme]} (${Math.round(x.score)})` : t.dash.themeShort[x.theme]);
  return t.dash.reason(listOf(bad.map(name), locale), bad.length, listOf(good.map((x) => t.dash.themeShort[x.theme]), locale), good.length, scoreAs === 'score');
}

/**
 * Waarom er geen score is: per reden de maatstaven, en of een langere periode helpt ("Geen score: geen actuele meting van
 * bodemvocht; geen peilbuis binnen 500 m. Kies een langere periode.").
 */
export function useNoScoreText() {
  const t = useMessages();
  const locale = useLocale();
  const w = t.dash.why;
  return (health: Health, series: Partial<Record<VariableId, Series>>) => {
    const name = (v: string) => t.variables[v as VariableId].name.toLowerCase();
    const list = (vs: string[]) => listOf([...new Set(vs)].map(name), locale);
    const absent = [...new Set(INDICATORS.filter((i) => health.weights[i.theme] > 0).map((i) => i.variable))].filter((v) => !series[v as VariableId]?.points.length);
    const parts = [
      health.stale.length ? w.stale(list(health.stale.map((s) => s.variable))) : '',
      health.short.length ? w.short(list(health.short)) : '',
      health.offSeason.length ? w.season(list(health.offSeason)) : '',
      health.far.length ? w.far(list(health.far.map((f) => f.variable))) : '',
      absent.includes('groundwater') ? w.noWell : '',
      absent.some((v) => v !== 'groundwater') ? w.none(list(absent.filter((v) => v !== 'groundwater'))) : '',
    ].filter(Boolean);
    if (!parts.length) return t.dash.scorePending;
    const longer = health.window !== 'year' && (health.stale.length + health.short.length + health.offSeason.length) > 0;
    return `${t.dash.noScoreTitle}: ${parts.join('; ')}.${longer ? ` ${w.longer}` : ''}`;
  };
}

/** De rang bij de slechtste maatstaf van een thema, als die niet goed is: "droger dan alle 10 eerdere jaren". */
export function RankNote({ indicators }: { indicators: IndicatorResult[] }) {
  const t = useMessages();
  const worst = [...indicators].sort((a, b) => a.score - b.score)[0];
  if (!worst || worst.method !== 'baseline' || !worst.worseThan || !worst.years || statusOfScore(worst.score) === 'good') return null;
  return <span className="muted small">{t.dash.worseThan(worst.variable === 'groundwater', worst.worseThan, worst.years)}</span>;
}

/** Een meetwaarde met eenheid, en waarmee ze in de score vergeleken wordt. */
export function useIndicatorText() {
  const t = useMessages();
  const locale = useLocale();
  // Het getal zonder eenheid (die staat er apart naast, via unitText), in de gekozen eenheid (°F …).
  const number = (variable: string, v: number) => {
    const { unit, digits } = VARIABLES[variable as VariableId];
    const shown = shownAs(v, unit, digits);
    return formatNumber(shown.value, shown.digits, locale);
  };
  const value = (variable: string, v: number) => {
    const { unit, digits } = VARIABLES[variable as VariableId];
    return formatValue(v, unit, digits, locale);
  };
  // Brandhaarden: elke brand telt; een grens van een halve brand zegt niemand iets.
  const versus = (i: IndicatorResult) => (i.method === 'norm'
    ? (i.reference === undefined ? '' : `${t.dash.limitShort} ${value(i.variable, i.reference)}`)
    : (i.normal === undefined ? '' : `${t.dash.usualShort} ${value(i.variable, i.normal)}`));
  return { number, value, versus };
}

/**
 * De kop van de toestand. Echte waarde: een woord (goed, aandacht, slecht) en hoeveel maatstaven goed zijn; de waarden
 * zelf staan in de themategels en de opbouw. Score: het getal met de peilschaal.
 */
export function ConditionHeadline({ health, score, diff, busy, spinner }: {
  health: Health; score: number | null; diff: number | null; busy: boolean; spinner: ReactNode;
}) {
  const t = useMessages();
  const scoreAs = useScoreAs();
  const status = statusOfScore(score);
  const reason = useReason(health);
  const why = reason && score !== null ? <p className="small banner-reason">{reason}</p> : null;
  if (scoreAs === 'score') {
    return (
      <>
        {busy ? spinner : (
          <>
            <p className="banner-number num">{score ?? '–'}<small> / 100</small></p>
            <div className="row">
              <StatusBadge status={status} />
              {score !== null && health.trend && <TrendLabel trend={health.trend} text={t.dash.yearChange(health.trend, diff)} />}
            </div>
            {why}
          </>
        )}
        <StaffGauge score={busy ? null : score} />
      </>
    );
  }
  if (busy) return <>{spinner}</>;
  const counted = health.indicators.filter((i) => health.weights[i.theme] > 0);
  const good = counted.filter((i) => statusOfScore(i.score) === 'good').length;
  return (
    <>
      <p className="banner-number banner-word">{score === null ? '–' : t.status[status]}</p>
      <div className="row">
        {counted.length > 0 && <span className="small num">{t.dash.goodCount(good, counted.length)}</span>}
        {score !== null && health.trend && <TrendLabel trend={health.trend} text={t.dash.yearChange(health.trend, null)} />}
      </div>
      {why}
      {/* Waar de toestand binnen zijn kleur ligt (oranje maar bijna groen), zonder het getal. */}
      <StaffGauge score={score} plain />
    </>
  );
}

/** Een themategel met echte waarde: de maatstaf die het slechtst scoort, met waarmee hij vergeleken wordt. */
export function ThemeValue({ indicators, score }: { indicators: IndicatorResult[]; score: number | null }) {
  const t = useMessages();
  const locale = useLocale();
  const { number, versus } = useIndicatorText();
  const worst = [...indicators].sort((a, b) => a.score - b.score)[0];
  if (!worst) return <><span className="kpi-value">–</span><StatusBadge status="unknown" /></>;
  const { unit } = VARIABLES[worst.variable as VariableId];
  const against = versus(worst);
  return (
    <>
      <span className="kpi-value">{number(worst.variable, worst.value)}{unit && <small>{unitText(unit, locale)}</small>}</span>
      <span className="muted small">{t.variables[worst.variable as VariableId].name}{against && ` · ${against}`}</span>
      <RankNote indicators={indicators} />
      <StatusBadge status={statusOfScore(score)} />
    </>
  );
}
