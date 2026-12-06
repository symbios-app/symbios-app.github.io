// De toestand als echte meetwaarden (standaard) of als score van 0 tot 100 (Instellingen). Voor de kopkaart, het
// rapport en de themategels; zie docs/decisions/021-score-en-vooruitkijken.md.
import type { ReactNode } from 'react';
import type { Health, IndicatorResult } from '../../../shared/score';
import { formatNumber, formatValue, unitText } from '../../charts/format';
import { useLocale, useMessages, useScoreAs } from '../../app/preferences';
import type { VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { StaffGauge, StatusBadge, TrendLabel, statusOfScore } from '../../ui/components';

/** Een meetwaarde met eenheid, en waarmee ze in de score vergeleken wordt. */
export function useIndicatorText() {
  const t = useMessages();
  const locale = useLocale();
  const number = (variable: string, v: number) => formatNumber(v, VARIABLES[variable as VariableId].digits, locale);
  const value = (variable: string, v: number) => {
    const { unit, digits } = VARIABLES[variable as VariableId];
    return formatValue(v, unit, digits, locale);
  };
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
  const locale = useLocale();
  const scoreAs = useScoreAs();
  const status = statusOfScore(score);
  if (scoreAs === 'score') {
    return (
      <>
        {busy ? spinner : (
          <>
            <p className="banner-number num">{score ?? '–'}<small> / 100</small></p>
            <div className="row">
              <StatusBadge status={status} />
              {score !== null && health.trend && <TrendLabel trend={health.trend} detail={diff === null ? undefined : formatNumber(diff, 0, locale, true)} />}
            </div>
          </>
        )}
        <StaffGauge score={busy ? null : score} />
      </>
    );
  }
  if (busy) return <>{spinner}</>;
  const good = health.indicators.filter((i) => statusOfScore(i.score) === 'good').length;
  return (
    <>
      <p className="banner-number banner-word">{score === null ? '–' : t.status[status]}</p>
      <div className="row">
        {health.indicators.length > 0 && <span className="small num">{t.dash.goodCount(good, health.indicators.length)}</span>}
        {score !== null && health.trend && <TrendLabel trend={health.trend} />}
      </div>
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
      <StatusBadge status={statusOfScore(score)} />
    </>
  );
}
