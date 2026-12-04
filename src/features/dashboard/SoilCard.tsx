// Bodemeigenschappen uit SoilGrids: tegels voor de bovenste laag en een profiel tot 2 m. Een modelschatting, geen meting.
import { carbonNitrogen, textureClass } from '../../../shared/soil';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadSoil } from '../../data/live/soil';
import type { Area, SoilLayer } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { DataTable, EmptyState, ErrorState, KpiTile, Loading, SourceInfo } from '../../ui/components';

const PARTS = ['clay', 'silt', 'sand'] as const;

/** Klei, silt en zand naast elkaar in één balk; de getallen staan erbij voor wie geen kleur ziet. */
function TextureBar({ layer }: { layer: SoilLayer }) {
  const t = useMessages();
  const locale = useLocale();
  const total = PARTS.reduce((sum, part) => sum + (layer[part] ?? 0), 0);
  const texture = textureClass(layer.sand, layer.silt, layer.clay);
  if (!texture || !total) return <>–</>;
  const parts = PARTS.map((part) => `${t.dash.soilParts[part]} ${formatNumber(((layer[part] ?? 0) / total) * 100, 0, locale)} %`).join(', ');
  return (
    <span className="texture">
      <span className="texture-bar" aria-hidden="true" title={parts}>
        {PARTS.map((part) => <span key={part} className={`texture-${part}`} style={{ flexGrow: layer[part] ?? 0 }} />)}
      </span>
      <span>{t.dash.textures[texture]}<span className="visually-hidden"> ({parts})</span></span>
    </span>
  );
}

export default function SoilCard({ area }: { area: Area }) {
  const t = useMessages();
  const locale = useLocale();
  const { data, error, retry } = useAsync(`bodemprofiel:${area.ref}`, () => loadSoil(area));
  const show = (v: number | null, digits: number) => (v === null ? '–' : formatNumber(v, digits, locale));
  const top = data?.layers[0];
  const texture = top ? textureClass(top.sand, top.silt, top.clay) : null;
  const cn = top ? carbonNitrogen(top.soc, top.nitrogen) : null;

  return (
    <section className="section" aria-labelledby="bodemeigenschappen">
      <h2 id="bodemeigenschappen">{t.dash.soilTitle}</h2>
      <p className="muted">{t.dash.soilText}</p>
      {error && <ErrorState message={t.data.sourceError(SOURCES.soilgrids.name, null)} onRetry={retry} />}
      {!error && !data && <Loading lines={2} />}
      {data && !top && <EmptyState title={t.dash.soilTitle}>{t.dash.soilEmpty}</EmptyState>}
      {top && (
        <>
          <div className="grid soil-tiles">
            <KpiTile tone="earth" label={t.dash.soilTexture} value={texture ? <span className="kpi-word">{t.dash.textures[texture]}</span> : '–'}>
              {texture && <span className="muted small">{t.dash.soilTextureParts(show(top.clay, 0), show(top.silt, 0), show(top.sand, 0))}</span>}
            </KpiTile>
            <KpiTile tone="earth" label={t.dash.soilPh} value={show(top.ph, 1)} unit="pH" />
            <KpiTile tone="earth" label={t.dash.soilCec} value={show(top.cec, 0)} unit="cmol/kg" />
            <KpiTile tone="earth" label={t.dash.soilSoc} value={show(top.soc, 0)} unit="g/kg" />
            <KpiTile tone="earth" label={t.dash.soilNitrogen} value={show(top.nitrogen, 1)} unit="g/kg" />
            <KpiTile tone="earth" label={t.dash.soilCn} value={show(cn, 0)}>
              <span className="muted small">{t.dash.soilCnNote}</span>
            </KpiTile>
            <KpiTile tone="earth" label={t.dash.soilDensity} value={show(top.density, 2)} unit="kg/dm³" />
            <KpiTile tone="earth" label={t.dash.soilGravel} value={show(top.gravel, 0)} unit="vol%" />
          </div>
          <h3 className="subhead">{t.dash.soilProfile}</h3>
          <p className="muted small">{t.dash.soilProfileText} {t.dash.textureNote}</p>
          <p className="texture-legend muted small" aria-hidden="true">
            {PARTS.map((part) => <span key={part}><i className={`texture-${part}`} />{t.dash.soilParts[part]}</span>)}
          </p>
          <DataTable
            caption={t.dash.soilProfile}
            rows={data.layers}
            rowKey={(l) => String(l.top)}
            columns={[
              { key: 'depth', label: t.dash.soilDepth, render: (l) => <span className="nowrap">{t.dash.soilDepthOf(l.top, l.bottom)}</span> },
              { key: 'texture', label: t.dash.soilTexture, render: (l) => <TextureBar layer={l} /> },
              { key: 'ph', label: 'pH', align: 'right', render: (l) => show(l.ph, 1) },
              { key: 'soc', label: `${t.dash.soilSoc} (g/kg)`, align: 'right', render: (l) => show(l.soc, 1) },
              { key: 'nitrogen', label: `${t.dash.soilNitrogen} (g/kg)`, align: 'right', render: (l) => show(l.nitrogen, 2) },
              { key: 'cec', label: 'CEC (cmol/kg)', align: 'right', render: (l) => show(l.cec, 0) },
              { key: 'density', label: `${t.dash.soilDensity} (kg/dm³)`, align: 'right', render: (l) => show(l.density, 2) },
            ]}
          />
        </>
      )}
      <SourceInfo source={SOURCES.soilgrids.name} url={SOURCES.soilgrids.url} tier={3} />
    </section>
  );
}
