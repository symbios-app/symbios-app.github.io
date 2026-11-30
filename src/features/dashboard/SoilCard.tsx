import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadSoil } from '../../data/live/soil';
import type { Area } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { ErrorState, KpiTile, Loading, SourceInfo } from '../../ui/components';

export default function SoilCard({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const { data, error, retry } = useAsync(`bodemkaart:${area.ref}`, () => loadSoil(area));
  const show = (v: number | null, digits: number) => (v === null ? '–' : formatNumber(v, digits, locale));
  return (
    <section className="section" aria-labelledby="bodemeigenschappen">
      <h2 id="bodemeigenschappen">{t.dash.soilTitle}</h2>
      <p className="muted">{t.dash.soilText}</p>
      {error && <ErrorState message={t.data.sourceError(SOURCES.soilgrids.name, null)} onRetry={retry} />}
      {!error && !data && <Loading lines={2} />}
      {data && (
        <div className="grid grid-3">
          <KpiTile label={t.dash.soilPh} value={show(data.ph, 1)} unit="pH" />
          <KpiTile label={t.dash.soilCec} value={show(data.cec, 0)} unit="cmol/kg" />
          <KpiTile label={t.dash.soilSoc} value={show(data.soc, 0)} unit="g/kg" />
        </div>
      )}
      <SourceInfo source={SOURCES.soilgrids.name} url={SOURCES.soilgrids.url} tier={3} />
    </section>
  );
}
