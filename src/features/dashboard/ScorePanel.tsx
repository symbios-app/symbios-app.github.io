import { THEME_WEIGHTS, type Health, type IndicatorResult } from '../../../shared/score';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { VariableId } from '../../data/types';
import { VARIABLES } from '../../data/variables';
import { DataTable, StatusBadge, statusOfScore } from '../../ui/components';
import { guidelineOf } from './VariableChart';

/** Per maatstaf wat gemeten is, waarmee vergeleken wordt en wat dat oplevert. */
export default function ScorePanel({ health }: { health: Health }) {
  const t = useMessages();
  const locale = useLocale();
  const value = (i: IndicatorResult, v: number) => {
    const variable = VARIABLES[i.variable as VariableId];
    return `${formatNumber(v, variable.digits, locale)} ${variable.unit}`;
  };
  return (
    <section className="section" aria-labelledby="opbouw">
      <h2 id="opbouw">{t.dash.scoreParts}</h2>
      <p className="muted">{t.dash.scoreExplain}</p>
      {health.limited && health.average !== null && <p>{t.dash.scoreLimited(String(Math.round(health.average)))}</p>}
      {health.indicators.length === 0 ? <p className="muted">{t.dash.scorePending}</p> : (
        <DataTable
          stack
          caption={t.dash.scoreParts}
          rows={health.indicators}
          rowKey={(i) => i.id}
          columns={[
            { key: 'theme', label: t.dash.theme, render: (i) => `${t.themes[i.theme]} (${Math.round(THEME_WEIGHTS[i.theme] * 100)}%)` },
            {
              key: 'name', label: t.dash.variable,
              render: (i) => `${t.variables[i.variable as VariableId].name}${i.variable === 'droughtDeficit' ? ` (${t.dash.annualMax})` : ''}`,
            },
            { key: 'value', label: t.dash.lastYear, align: 'right', render: (i) => value(i, i.value) },
            {
              key: 'ref', label: t.dash.comparedWith,
              render: (i) => (i.method === 'norm'
                ? t.dash.normOf(value(i, guidelineOf(i.variable as VariableId)!.max!))
                : t.dash.baselineOf(value(i, i.normal!), i.years!)),
            },
            { key: 'score', label: t.dash.partScore, align: 'right', render: (i) => <StatusBadge status={statusOfScore(i.score)} label={String(Math.round(i.score))} /> },
          ]}
        />
      )}
    </section>
  );
}
