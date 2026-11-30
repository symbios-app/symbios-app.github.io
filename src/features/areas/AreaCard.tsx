import { Link } from 'react-router';
import { useLocale, useMessages } from '../../app/preferences';
import type { AreaSummary } from '../../data';
import { StaffGauge, StatusBadge, TrendLabel, statusOfScore } from '../../ui/components';
import AreaShape from './AreaShape';

export default function AreaCard({ summary: { area, health }, heading: Heading = 'h3', onFocusArea }: {
  summary: AreaSummary; heading?: 'h2' | 'h3'; onFocusArea?: (slug: string) => void;
}) {
  const t = useMessages();
  const locale = useLocale();
  const score = health.score === null ? null : Math.round(health.score);
  return (
    // De kaart licht op bij aanwijzen; de naam is de link, zodat toetsenbord en schermlezer die vinden.
    <article className="areacard" onMouseEnter={() => onFocusArea?.(area.slug)}>
      <AreaShape area={area} size={72} />
      <div className="areacard-body">
        <Heading className="areacard-name">
          <Link to={`/gebieden/${area.slug}`} onFocus={() => onFocusArea?.(area.slug)}>{area.name}</Link>
        </Heading>
        <p className="muted small">
          {t.areaTypes[area.type]}, {area.provinces.join(' en ')}. {area.ha.toLocaleString(locale)} {t.areas.hectares}.
        </p>
        <div className="row">
          <StatusBadge status={statusOfScore(score)} />
          <span className="num areacard-score">
            <span className="visually-hidden">{t.areas.scoreSimulated}: </span>
            {score ?? '–'}<small> / 100</small>
          </span>
          {health.trend && <TrendLabel trend={health.trend} />}
        </div>
        <StaffGauge score={score} />
      </div>
    </article>
  );
}
