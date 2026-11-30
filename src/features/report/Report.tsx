// Afdrukbaar rapport van één gebied; "opslaan als PDF" doet de browser.
import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { aggregate, within } from '../../../shared/aggregate';
import { addDays } from '../../../shared/dates';
import { health as healthOf } from '../../../shared/score';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber } from '../../charts/format';
import { useLocale, useMessages, usePreferences } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { areaPath, resolveArea } from '../../data/areas';
import { loadSpecies } from '../../data/live/gbif';
import { useMeasures } from '../../data/local';
import type { Area, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { Button, DataTable, ErrorState, Loading, StaffGauge, StatusBadge, statusOfScore } from '../../ui/components';
import ScorePanel from '../dashboard/ScorePanel';
import { today, useSources } from '../dashboard/useSources';

const CHARTS: VariableId[] = ['temperature', 'precipitation', 'groundwater', 'soilMoisture', 'ammonia', 'observations'];

export default function ReportRoute() {
  const { ref = '' } = useParams();
  const [params] = useSearchParams();
  const t = useMessages();
  const { data: area, error, retry } = useAsync(`rapport:${ref}`, () => resolveArea(ref, params.get('naam')));
  useTitle(area ? t.report.title(area.name) : t.report.open);
  if (error) return <ErrorState message={t.area.unknownText} onRetry={retry} />;
  if (!area) return <Loading lines={8} />;
  return <Report area={area} />;
}

function Report({ area }: { area: Area }) {
  const t = useMessages();
  const r = t.report;
  const locale = useLocale();
  const { lang } = usePreferences();
  const { series, groups } = useSources(area, '');
  const measures = useMeasures(area.ref);
  const until = addDays(today(), -1);
  const species = useAsync(`rapport-soorten:${area.ref}`, () => loadSpecies(area, addDays(until, -364), until));
  const health = useMemo(() => healthOf(Object.fromEntries(Object.entries(series).map(([id, s]) => [id, s.points])), until), [series, until]);
  const score = health.score === null ? null : Math.round(health.score);
  const waiting = Object.values(groups).some((g) => g.loading && g.data === undefined && !g.error) || (!species.data && !species.error);
  const period = { from: addDays(until, -1826), to: until };

  return (
    <article className="page report">
      <div className="row no-print">
        <Button onClick={() => window.print()} disabled={waiting}>{r.print}</Button>
        <Link to={areaPath(area.ref, area.kind === 'point' || area.kind === 'drawn' ? area.name : undefined)}>{r.back}</Link>
        {waiting && <span className="muted small" role="status">{r.loading}</span>}
      </div>
      <header className="page-head">
        <h1>{r.title(area.name)}</h1>
        <p className="muted">{t.kinds[area.kind]}, {area.ha.toLocaleString(locale)} {t.area.hectares}. {r.made(formatDate(today(), 'day', locale))}.</p>
      </header>

      <section className="section" aria-labelledby="r-score">
        <h2 id="r-score">{r.score}</h2>
        <div className="report-score">
          <p className="banner-number num">{score ?? '–'}<small> / 100</small></p>
          <StatusBadge status={statusOfScore(score)} />
          <StaffGauge score={score} />
        </div>
        <p className="small">{r.disclaimer}</p>
      </section>

      <ScorePanel health={health} />

      <section className="section" aria-labelledby="r-verloop">
        <h2 id="r-verloop">{r.trends}</h2>
        {CHARTS.filter((id) => series[id]?.points.length).map((id) => {
          const variable = VARIABLES[id];
          const title = `${t.variables[id].name}${variable.unit ? ` (${variable.unit})` : ''}`;
          const buckets = aggregate(within(series[id]!.points, period), 'month', variable.aggregate);
          return (
            <figure key={id} className="chartframe">
              <figcaption><h3>{title}</h3></figcaption>
              <TimeChart title={title} series={[{ id, label: t.variables[id].name, points: buckets.map((b) => ({ date: b.date, value: b.value })) }]}
                step="month" unit={variable.unit} digits={variable.digits} height={180} type={variable.aggregate === 'sum' ? 'bar' : 'line'} />
            </figure>
          );
        })}
      </section>

      {species.data && species.data.rows.length > 0 && (
        <section className="section" aria-labelledby="r-soorten">
          <h2 id="r-soorten">{r.species}</h2>
          <DataTable caption={r.species} rows={species.data.rows.slice(0, 10)} rowKey={(s) => String(s.key)}
            columns={[
              { key: 'name', label: t.dash.species, render: (s) => (lang === 'nl' ? s.dutch ?? s.latin : s.latin) },
              { key: 'latin', label: 'Latin', render: (s) => <em>{s.latin}</em> },
              { key: 'n', label: t.dash.records, align: 'right', render: (s) => formatNumber(s.records, 0, locale) },
            ]} />
        </section>
      )}

      {measures.length > 0 && (
        <section className="section" aria-labelledby="r-beheer">
          <h2 id="r-beheer">{r.measures}</h2>
          <ul>{measures.map((m) => <li key={m.id}>{formatDate(m.date, 'day', locale)}: {t.measureKinds[m.kind]}{m.note && `, ${m.note}`}</li>)}</ul>
        </section>
      )}

      <section className="section" aria-labelledby="r-bronnen">
        <h2 id="r-bronnen">{r.sources}</h2>
        <ul className="small">{Object.values(SOURCES).map((s) => <li key={s.name}>{s.name} ({s.licence}): <a href={s.url}>{s.url}</a></li>)}</ul>
      </section>
    </article>
  );
}
