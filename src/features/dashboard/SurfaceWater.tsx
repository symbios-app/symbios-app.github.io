// Oppervlaktewater: de laatste meting bij het dichtstbijzijnde meetpunt van Rijkswaterstaat (alleen in Nederland).
import type { WaterMeasure } from '../../../shared/water';
import { formatMoment, formatNumber, shownAs, unitText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadSurfaceWater } from '../../data/live/water';
import type { Area } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { ErrorState, KpiTile, Loading, SourceInfo } from '../../ui/components';

const DIGITS: Record<WaterMeasure, number> = { T: 1, WATHTE: 0, TROEBHD: 1 };

export default function SurfaceWater({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const { data, error, retry } = useAsync(`oppervlaktewater:${area.ref}`, () => loadSurfaceWater(area));

  return (
    <section className="section" aria-labelledby="oppervlaktewater">
      <h2 id="oppervlaktewater">{t.surface.title}</h2>
      <p className="muted">{t.surface.text}</p>
      {error && <ErrorState message={t.data.sourceError(SOURCES.rws.name, null)} onRetry={retry} />}
      {!error && data === undefined && <Loading lines={1} />}
      {data === null && <p className="muted small">{t.surface.off}</p>}
      {data && !data.near && <p className="muted small">{t.surface.none}</p>}
      {data && data.near > 0 && !data.readings.length && <p className="muted small">{t.surface.old}</p>}
      {data && data.readings.length > 0 && (
        <>
          <div className="grid grid-4">
            {data.readings.map((r) => (
              <KpiTile key={r.measure} tone="water" label={t.surface.measures[r.measure]}
                value={((s) => formatNumber(s.value, s.digits, locale))(shownAs(r.value, r.unit, DIGITS[r.measure]))} unit={unitText(r.unit, locale)}>
                <span className="muted small">
                  {t.surface.where(r.point, r.km ? formatNumber(r.km, 1, locale) : null)} · {formatMoment(r.observed_at, locale)}
                </span>
              </KpiTile>
            ))}
          </div>
          <SourceInfo source={SOURCES.rws.name} url={SOURCES.rws.url} kind={SOURCES.rws.kind} />
        </>
      )}
    </section>
  );
}
