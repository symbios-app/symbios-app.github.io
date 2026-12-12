// Hoogte, helling en ligging uit het hoogtemodel (Copernicus DEM, 90 m). Verandert niet, dus niet in de score.
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadTerrain } from '../../data/live/terrain';
import type { Area } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { Detail, ErrorState, KpiTile, Loading, SourceInfo } from '../../ui/components';

export default function TerrainCard({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const d = t.dash;
  const { data, error, retry } = useAsync(`terrein:${area.ref}`, () => loadTerrain(area));
  const n = (v: number, digits = 0) => formatNumber(v, digits, locale);
  return (
    <section className="section" aria-labelledby="terrein">
      <h2 id="terrein">{d.terrainTitle}</h2>
      {error && <ErrorState message={t.data.sourceError(SOURCES.dem.name, null)} onRetry={retry} />}
      {!error && data === undefined && <Loading lines={1} />}
      {data === null && <p className="muted">{d.noData}</p>}
      {data && (
        <>
          <div className="grid soil-tiles">
            <KpiTile tone="earth" label={d.terrainHeight} value={n(data.mean)} unit="m">
              <span className="muted small">{d.terrainRange(n(data.min), n(data.max))}</span>
            </KpiTile>
            <KpiTile tone="earth" label={d.terrainSlope} value={data.slope === null ? '–' : n(data.slope, 1)} unit={data.slope === null ? undefined : '°'}>
              {data.slope === null ? <span className="muted small">{d.terrainTooLarge}</span> : <Detail><span className="muted small">{d.terrainStep(n(data.step))}</span></Detail>}
            </KpiTile>
            <KpiTile tone="earth" label={d.terrainAspect} value={data.aspect ? <span className="kpi-word">{d.aspects[data.aspect]}</span> : '–'} />
          </div>
          <SourceInfo source={SOURCES.dem.name} />
        </>
      )}
    </section>
  );
}
