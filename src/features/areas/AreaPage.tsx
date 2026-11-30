// Voorlopige gebiedspagina; het volledige dashboard volgt in fase 4.
import { Link, useParams } from 'react-router';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { useTitle } from '../../app/useTitle';
import { areaSummaries } from '../../data';
import { EmptyState, ErrorState, KpiTile, Loading, SourceInfo, StaffGauge, statusOfScore } from '../../ui/components';
import AreaShape from './AreaShape';

export default function AreaPage() {
  const { slug = '' } = useParams();
  const t = useMessages();
  const locale = useLocale();
  const { data, error, loading, retry } = useAsync('areas', areaSummaries);
  const summary = data?.find((s) => s.area.slug === slug);
  useTitle(summary?.area.name ?? t.areas.title);

  if (error) return <ErrorState message={error} onRetry={retry} />;
  if (loading) return <Loading lines={5} />;
  if (!summary) {
    return (
      <div className="page">
        <h1>{t.area.unknown}</h1>
        <p><Link to="/gebieden">{t.area.all}</Link></p>
      </div>
    );
  }
  const { area, health } = summary;
  const score = health.score === null ? null : Math.round(health.score);
  return (
    <div className="page">
      <div className="areahead">
        <div className="page-head">
          <p><Link to="/gebieden">{t.area.all}</Link></p>
          <h1>{area.name}</h1>
          <p className="muted">
            {t.areaTypes[area.type]}, {area.provinces.join(' en ')}. {area.ha.toLocaleString(locale)} {t.areas.hectares}.{' '}
            {area.natura2000 ? t.areas.natura2000 : t.areas.nationalPark}.
          </p>
        </div>
        <AreaShape area={area} size={140} />
      </div>
      <section className="section" aria-labelledby="score">
        <h2 id="score">{t.areas.score}: <span className="num">{score ?? '–'}</span></h2>
        <StaffGauge score={score} />
        <SourceInfo source="Symbios" updated={health.updated_at} tier={3} simulated />
      </section>
      <section className="section" aria-labelledby="thema">
        <h2 id="thema">{t.area.themes}</h2>
        <div className="grid grid-4">
          {health.themes.map((theme) => {
            const value = theme.score === null ? null : Math.round(theme.score);
            return <KpiTile key={theme.theme} label={t.themes[theme.theme]} value={value ?? '–'} unit="/ 100" status={statusOfScore(value)} />;
          })}
        </div>
      </section>
      <EmptyState title={t.building.title}>{t.area.more}</EmptyState>
    </div>
  );
}
