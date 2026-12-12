// Afdrukbaar rapport van één gebied; "opslaan als PDF" doet de browser.
import { useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { aggregate, usableStep, within } from '../../../shared/aggregate';
import { addDays } from '../../../shared/dates';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber, spanText, unitText, variableAxis } from '../../charts/format';
import { useLocale, useMessages, usePreferences } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { areaPath, resolveArea } from '../../data/areas';
import { loadSpecies } from '../../data/live/gbif';
import { releaseText, siteLink, wdpaRelease } from '../../data/live/wdpa';
import { useMeasureItems } from '../../data/items';
import type { Area, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';
import { Button, DataTable, ErrorState, Loading, Spinner } from '../../ui/components';
import { PeriodPicker, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { HISTORY_START } from '../../data/live/weather';
import { ConditionHeadline } from '../dashboard/Condition';
import ScorePanel from '../dashboard/ScorePanel';
import { today, useSources } from '../dashboard/useSources';
import { customScore, useHealth, useWeightText } from '../dashboard/useHealth';
import { useDefaults } from '../../data/local';

const CHARTS: VariableId[] = ['temperature', 'precipitation', 'groundwater', 'soilMoisture', 'ammonia', 'observations'];

/** De WDPA vraagt in een publicatie de bron met maand en jaar en een link. */
function ProtectedLine({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const release = useAsync('wdpa:uitgave', wdpaRelease);
  const link = siteLink(Number(area.ref.slice(5)));
  return <p className="muted small">{t.area.protectedCredit(releaseText(release.data ?? null, locale))}: <a href={link}>{link}</a></p>;
}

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
  const sources = useSources(area, '');
  const { series, groups } = sources;
  const measures = useMeasureItems(area.ref);
  const until = addDays(today(), -1);
  const species = useAsync(`rapport-soorten:${area.ref}`, () => loadSpecies(area, addDays(until, -364), until));
  const references = useMemo(() => ({ ammonia: sources.ammonia.max }), [sources.ammonia.max]);
  const health = useHealth(series, until, 'year', area.centre.lat, references);
  // Eigen luchtgrenzen of gewichten: het rapport zegt welke.
  const defaults = useDefaults();
  const weightText = useWeightText();
  // De score rekent zolang weer, lucht of water nog laadt (en de soorten, die bepalen de grens voor ammoniak).
  const busy = [groups.weather, groups.air, groups.water, groups.river].some((g) => g.loading || (g.data === undefined && !g.error)) || sources.plants.loading || sources.membersLoading;
  const score = health.score === null || busy ? null : Math.round(health.score);
  const waiting = busy || Object.values(groups).some((g) => g.loading && g.data === undefined && !g.error) || (!species.data && !species.error);
  // Standaard de laatste vijf jaar; de keuze staat in de URL en de data komen mee op papier.
  const [span, setSpan] = usePeriodParam('periode');
  const period = resolvePeriod(span, HISTORY_START, until, '5year');

  return (
    <article className="page report">
      <div className="row no-print">
        <Button onClick={() => window.print()} disabled={waiting}>{r.print}</Button>
        <Link to={areaPath(area.ref, area.kind === 'point' || area.kind === 'drawn' ? area.name : undefined)}>{r.back}</Link>
        {waiting && <span className="muted small" role="status">{r.loading}</span>}
      </div>
      <header className="page-head">
        <h1>{r.title(area.name)}</h1>
        <p className="muted">{area.designation ?? t.kinds[area.kind]}, {area.ha.toLocaleString(locale)} {t.area.hectares}. {r.made(formatDate(today(), 'day', locale))}.</p>
        {area.kind === 'protected' && <ProtectedLine area={area} />}
      </header>

      <section className="section" aria-labelledby="r-score">
        <h2 id="r-score">{r.score}</h2>
        <div className="report-score">
          <ConditionHeadline health={health} score={score} diff={null} busy={busy}
            spinner={<div className="score-busy"><Spinner size="l" label={t.dash.scoreBusy} /><span aria-hidden="true">{t.dash.scoreBusy}…</span></div>} />
        </div>
        <p className="small">{r.disclaimer}</p>
        {customScore(defaults) && <p className="small">{t.dash.customScoreNote(t.settings.airOptions[defaults.air], weightText)}</p>}
      </section>

      <ScorePanel health={health} series={series} busy={busy} />

      <section className="section" aria-labelledby="r-verloop">
        <h2 id="r-verloop">{r.trends}</h2>
        <div className="no-print">
          <PeriodPicker value={span} onChange={setSpan} period={period} first={HISTORY_START} last={until} about={r.trends} fallback="5year" />
        </div>
        <p className="muted small num print-only">{spanText(period.from, period.to, 'day', locale)}</p>
        {CHARTS.filter((id) => series[id]?.points.length).map((id) => {
          const variable = VARIABLES[id];
          const title = `${t.variables[id].name}${variable.unit ? ` (${unitText(variable.unit, locale)})` : ''}`;
          const step = variable.frequency === 'year' ? 'year' : usableStep('auto', period, variable.frequency);
          // Maandwaarden dragen de eerste dag van de maand: die maand ook meenemen.
          const from = variable.frequency === 'month' ? `${period.from.slice(0, 7)}-01` : period.from;
          const buckets = aggregate(within(series[id]!.points, { from, to: period.to }), step, variable.aggregate);
          return (
            <figure key={id} className="chartframe">
              <figcaption><h3>{title}</h3></figcaption>
              <TimeChart title={title} yLabel={variableAxis(t.variables[id], variable.unit, locale)} series={[{ id, label: t.variables[id].name, points: buckets.map((b) => ({ date: b.date, value: b.value })) }]}
                step={step} unit={variable.unit} digits={variable.digits} height={180} type={variable.aggregate === 'sum' ? 'bar' : 'line'} />
            </figure>
          );
        })}
      </section>

      {species.data && species.data.rows.length > 0 && (
        <section className="section" aria-labelledby="r-soorten">
          <h2 id="r-soorten">{r.species}</h2>
          <DataTable caption={r.species} rows={species.data.rows.slice(0, 10)} rowKey={(s) => String(s.key)}
            columns={[
              { key: 'name', label: t.dash.species, render: (s) => (lang === 'nl' ? s.dutch : s.english) ?? s.latin },
              { key: 'latin', label: r.latin, render: (s) => <em>{s.latin}</em> },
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
        <ul className="small">{(Object.keys(SOURCES) as (keyof typeof SOURCES)[]).map((id) => <li key={id}>{SOURCES[id].name} ({t.about.facts[id][3]}): <a href={SOURCES[id].url}>{SOURCES[id].url}</a></li>)}</ul>
      </section>
    </article>
  );
}
