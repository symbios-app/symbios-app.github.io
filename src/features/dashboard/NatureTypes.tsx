// Welke natuurtypen er liggen: in Nederland de habitattypen (Natura 2000-habitattypenkaart van BIJ12) met hun
// oppervlakte en kwaliteit, overal de landbedekking (ESA WorldCover 2021) binnen de grens.
import { habitatName } from '../../../shared/habitats';
import { LANDCOVER_COLOURS } from '../../../shared/landcover';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadHabitats, loadLandCover, type HabitatRow } from '../../data/live/naturetypes';
import type { Area } from '../../data/types';
import { DataTable, ErrorState, Loading, SourceInfo } from '../../ui/components';

const total = (r: HabitatRow) => r[1] + r[2] + r[3] + r[4];
const hex = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Goed, matig, slecht en onbekend naast elkaar; de woorden staan erbij voor wie geen kleur ziet. */
function QualityBar({ row }: { row: HabitatRow }) {
  const t = useMessages();
  const locale = useLocale();
  const sum = total(row) || 1;
  const parts = ([1, 2, 3, 4] as const).filter((i) => row[i] > 0);
  const text = parts.map((i) => `${t.nature.quality[i - 1]} ${formatNumber((row[i] / sum) * 100, 0, locale)}%`).join(', ');
  return (
    <span className="quality">
      <span className="quality-bar" aria-hidden="true">
        {parts.map((i) => <span key={i} className={`quality-${i}`} style={{ flexGrow: row[i] }} />)}
      </span>
      <span className="small">{text}</span>
    </span>
  );
}

function Habitats({ area }: { area: Area }) {
  const t = useMessages();
  const n = t.nature;
  const locale = useLocale();
  const { data, error, retry } = useAsync(`habitattypen:${area.ref}`, () => loadHabitats(area));
  if (data === null) return null;
  if (error) return <ErrorState message={t.data.sourceError('BIJ12', null)} onRetry={retry} />;
  if (!data) return <Loading lines={3} />;
  const sum = data.rows.reduce((a, r) => a + total(r), 0);
  return (
    <div className="nature-block">
      <h3>{n.habitatsTitle}</h3>
      <p className="muted small">
        {data.whole ? n.habitatsWhole(data.years ? data.years.join('–').replace(/^(\d+)–\1$/, '$1') : null) : n.habitatsNear}
        {data.partial && ` ${n.habitatsPartial}`}
      </p>
      {data.rows.length ? (
        <DataTable
          caption={n.habitatsTitle}
          rows={data.rows}
          rowKey={(r) => r[0]}
          stack
          columns={[
            { key: 'type', label: n.type, render: (r) => <span><b>{habitatName(r[0], data.names, locale)}</b> <span className="muted small">{r[0]}</span></span> },
            {
              key: 'area', label: n.area, align: 'right', sort: total,
              render: (r) => `${formatNumber(total(r), total(r) < 10 ? 1 : 0, locale)} ha${data.whole && sum ? ` (${formatNumber((total(r) / sum) * 100, 0, locale)}%)` : ''}`,
            },
            { key: 'quality', label: n.qualityTitle, info: n.qualityInfo, render: (r) => <QualityBar row={r} /> },
          ]}
        />
      ) : <p className="muted">{n.habitatsNone}</p>}
      <SourceInfo kind="mapping" source={n.habitatsSource} url="https://www.bij12.nl/onderwerpen/natuur-en-landschap/natura-2000/habitattypenkaarten/" />
    </div>
  );
}

function LandCover({ area }: { area: Area }) {
  const t = useMessages();
  const n = t.nature;
  const locale = useLocale();
  const { data, error, retry } = useAsync(`landbedekking:${area.ref}`, () => loadLandCover(area));
  if (error) return <ErrorState message={t.data.sourceError('ESA WorldCover', null)} onRetry={retry} />;
  if (data === undefined) return <Loading lines={2} />;
  if (data === null) return null;
  const shown = data.shares.map((share, i) => ({ share, i })).filter((c) => c.share >= 0.005).sort((a, b) => b.share - a.share);
  const label = (i: number) => t.layers.landcover.legend[i];
  return (
    <div className="nature-block">
      <h3>{n.landTitle}</h3>
      <span className="cover-bar" aria-hidden="true">
        {shown.map((c) => <span key={c.i} style={{ flexGrow: c.share, background: hex(LANDCOVER_COLOURS[c.i]) }} title={label(c.i)} />)}
      </span>
      <ul className="cover-legend">
        {shown.map((c) => (
          <li key={c.i}><span className="cover-swatch" style={{ background: hex(LANDCOVER_COLOURS[c.i]) }} aria-hidden="true" />
            {label(c.i)} <b className="num">{formatNumber(c.share * 100, c.share < 0.1 ? 1 : 0, locale)}%</b></li>
        ))}
      </ul>
      <SourceInfo kind="satellite" source={n.landSource} url="https://esa-worldcover.org/" />
    </div>
  );
}

export default function NatureTypes({ area }: { area: Area }) {
  const t = useMessages();
  return (
    <section className="section" aria-labelledby="natuurtypen">
      <h2 id="natuurtypen">{t.nature.title}</h2>
      <Habitats area={area} />
      <LandCover area={area} />
    </section>
  );
}
