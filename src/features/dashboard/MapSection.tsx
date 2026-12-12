import { lazy, useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Period } from '../../../shared/aggregate';
import { NETHERLANDS, overlaps } from '../../../shared/region';
import { useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { clickable } from '../../data/live/featureInfo';
import type { NearFire } from '../../data/live/fires';
import { loadRecords } from '../../data/live/gbif';
import { wellSourcesFor } from '../../data/live/wells';
import { useDefaults } from '../../data/local';
import type { Area, SpeciesGroup, SpeciesRecord, Well } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { Select, SourceInfo } from '../../ui/components';
import Lazy from '../map/Lazy';
import { overlaysAt, type OverlayId } from '../map/overlays';

const DetailMap = lazy(() => import('./DetailMap'));
const NONE: SpeciesRecord[] = [];
const NO_WELLS: Well[] = [];
const NO_FIRES: NearFire[] = [];

/** Gevuld = meting in de afgelopen week; hol = alleen oudere metingen. */
export function WellLegend() {
  const t = useMessages();
  return (
    <p className="muted small well-legend">
      <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle className="legend-well" cx="12" cy="12" r="8.5" /></svg> {t.dash.wellFresh}</span>
      <span><svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle className="legend-well old" cx="12" cy="12" r="6" /></svg> {t.dash.wellOld}</span>
    </p>
  );
}

export default function MapSection({ area, period, wells, nearby, selected, onWell, fires }: {
  area: Area; period: Period; wells?: Well[]; nearby?: boolean; selected?: string; onWell: (id: string) => void;
  /** Brandhaarden van de laatste tien dagen; undefined als de koppeling niet aanstaat. */
  fires?: NearFire[];
}) {
  const t = useMessages();
  // Welke lagen eerst aan staan: Instellingen → Kaarten. Waarnemingen worden pas opgehaald als die laag aan is.
  const shown = useDefaults();
  const [showWells, setShowWells] = useState(shown.showWells);
  const [showFires, setShowFires] = useState(shown.showFires);
  const [showRecords, setShowRecords] = useState(shown.showObservations);
  const [group, setGroup] = useState<SpeciesGroup | ''>('');
  const records = useAsync(showRecords ? `punten:${area.ref}:${period.from}:${period.to}` : '',
    async () => (showRecords ? loadRecords(area, period.from, period.to) : null));

  const found = useMemo(() => (records.data?.records ?? NONE).filter((r) => !group || r.group === group), [records.data, group]);
  const shownRecords = showRecords ? found : NONE;
  const shownWells = showWells ? wells ?? NO_WELLS : NO_WELLS;
  const shownFires = showFires ? fires ?? NO_FIRES : NO_FIRES;
  const groups = [...new Set((records.data?.records ?? NONE).map((r) => r.group))];
  // Kaartlaag uit de URL (?kaartlaag=habitat); alleen lagen die op deze plek bestaan.
  const [params, setParams] = useSearchParams();
  const available = useMemo(() => overlaysAt(area.centre.lat, area.centre.lon), [area]);
  const overlay = available.find((o) => o.id === params.get('kaartlaag'));
  // Welke laag tegels miste; bij een andere laag geldt de melding niet meer.
  const [trouble, setTrouble] = useState<OverlayId | null>(null);
  const onTrouble = useCallback(() => setTrouble(overlay?.id ?? null), [overlay]);
  const chooseOverlay = (id: OverlayId | '') => setParams((previous) => {
    const next = new URLSearchParams(previous);
    if (id) next.set('kaartlaag', id); else next.delete('kaartlaag');
    return next;
  }, { replace: true, preventScrollReset: true });

  return (
    <section className="section" aria-labelledby="gebiedskaart">
      <h2 id="gebiedskaart">{t.dash.mapTitle}</h2>
      <div className="mapgrid">
        <Lazy className="map map-detail">
          <DetailMap area={area} wells={shownWells} selected={selected} records={shownRecords} onWell={onWell} overlay={overlay} onTrouble={onTrouble} fires={shownFires} />
        </Lazy>
        <fieldset className="layers">
          <legend>{t.dash.layers}</legend>
          <label className="check">
            <input type="checkbox" checked={showWells} onChange={(e) => setShowWells(e.target.checked)} />
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle className="legend-well" cx="12" cy="12" r="8" /></svg>
            {t.dash.wellsLayer}{wells && ` (${wells.length})`}
          </label>
          <label className="check">
            <input type="checkbox" checked={showRecords} onChange={(e) => setShowRecords(e.target.checked)} />
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle className="map-observation" cx="12" cy="12" r="7" /></svg>
            {t.dash.observationsLayer}
          </label>
          {fires && (
            <label className="check">
              <input type="checkbox" checked={showFires} onChange={(e) => setShowFires(e.target.checked)} />
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><circle className="legend-fire" cx="12" cy="12" r="7" /></svg>
              {t.dash.firesLayer(fires.length)}
            </label>
          )}
          {/* Een soortgroep kiezen heeft alleen zin als de waarnemingen aan staan. */}
          {showRecords && (
            <Select<SpeciesGroup | ''>
              label={t.dash.group}
              value={group}
              onChange={setGroup}
              options={[{ value: '', label: t.dash.allGroups }, ...groups.map((g) => ({ value: g, label: t.speciesGroups[g] }))]}
            />
          )}
          <p className="muted small" role="status">
            {!showRecords ? '' : records.error ? t.data.sourceError(SOURCES.gbif.name, null)
              : !records.data ? t.data.loadingFrom(SOURCES.gbif.name)
                : t.dash.observationsShown(found.length, group ? found.length : records.data.total)}
          </p>
          {nearby && <p className="muted small">{t.dash.wellsNearby}</p>}
          {(wells?.length ?? 0) > 0 && <WellLegend />}
          <Select<OverlayId | ''>
            label={t.layers.title}
            value={overlay?.id ?? ''}
            onChange={chooseOverlay}
            options={[{ value: '', label: t.layers.none }, ...available.map((o) => ({ value: o.id, label: t.layers[o.id].name }))]}
          />
          {overlay && (
            <div className="overlay-info">
              <p className="muted small">{t.layers[overlay.id].about}{clickable(overlay) && ` ${t.layers.clickHint}`}</p>
              {trouble === overlay.id && <p className="small" role="status">{t.layers.partial}</p>}
              {overlay.legend && (
                <ul className="overlay-legend small" aria-label={t.layers[overlay.id].name}>
                  {overlay.legend.map((color, i) => (
                    <li key={color}><span className="swatch" style={{ background: color }} aria-hidden="true" />{t.layers[overlay.id].legend[i]}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </fieldset>
      </div>
      <SourceInfo source={[SOURCES.gbif.name, ...wellSourcesFor(area.bbox).map((s) => SOURCES[s].name), fires && SOURCES.firms.name, overlaps(area.bbox, NETHERLANDS) ? 'PDOK' : 'OpenStreetMap', overlay && SOURCES[overlay.source].name].filter(Boolean).join('; ')} />
    </section>
  );
}
