// Wat de planten zeggen: de gemiddelde Ellenberg-waarden van de wilde vaatplanten (shared/ellenberg.ts), naast de
// grondwaterstand (BRO) en de pH van de bodemkaart (SoilGrids). Beide kanten zijn ruw; daarom alleen "past" of "wijkt af".
import { addDays } from '../../../shared/dates';
import {
  MOISTURE_CLASSES, REACTION_CLASSES, agrees, groundwaterClass, moistureClass, nutrientClass, phClass, plantIndicators, reactionClass,
} from '../../../shared/ellenberg';
import { closeEnough } from '../../../shared/score';
import { formatNumber } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { loadEllenberg } from '../../data/ellenberg';
import { loadPlantNames } from '../../data/live/gbif';
import { loadSoil } from '../../data/live/soil';
import type { Area, Series } from '../../data/types';
import { DataTable, Detail, EmptyState, ErrorState, Loading, StatusBadge } from '../../ui/components';
import { today } from './useSources';

type Row = { id: 'moisture' | 'reaction' | 'nutrients'; plants: string; measured: string; fits: boolean | null };

/** De gemiddelde grondwaterstand van het laatste jaar, als de peilbuis dichtbij genoeg is. */
function recentDepth(series: Series | undefined, day: string) {
  if (!series || !closeEnough(series.where, series.resolution_m)) return null;
  const recent = series.points.filter((p) => p.observed_at >= addDays(day, -365) && p.status !== 'suspect');
  return recent.length >= 4 ? recent.reduce((a, p) => a + p.value, 0) / recent.length : null;
}

export default function PlantSignals({ area, groundwater }: { area: Area; groundwater?: Series }) {
  const t = useMessages();
  const p = t.dash.plantSignals;
  const locale = useLocale();
  const day = today();
  const { data, error, retry } = useAsync(`plantwaarden:${area.ref}`, async () => {
    const [table, names] = await Promise.all([loadEllenberg(), loadPlantNames(area, day)]);
    return plantIndicators(table, names);
  });
  // Dezelfde aanvraag als het bodemprofiel; mislukt die, dan alleen geen pH.
  const soil = useAsync(`bodemprofiel:${area.ref}`, () => loadSoil(area));
  const n = (v: number, digits = 1) => formatNumber(v, digits, locale);

  let body;
  if (error) body = <ErrorState message={t.data.sourceError('GBIF', null)} onRetry={retry} />;
  else if (!data) body = <Loading lines={3} />;
  else if (!data.moisture && !data.reaction && !data.nutrients) body = <EmptyState title={p.title}>{p.tooFew}</EmptyState>;
  else {
    const depth = recentDepth(groundwater, day);
    const top = soil.data?.layers.filter((l) => l.top < 15 && l.ph !== null) ?? [];
    const ph = top.length ? top.reduce((a, l) => a + l.ph!, 0) / top.length : null;
    const rows: Row[] = [];
    if (data.moisture) {
      const plants = moistureClass(data.moisture.mean);
      rows.push({
        id: 'moisture', plants: `${n(data.moisture.mean)} · ${p.moisture[plants]}`,
        measured: depth === null ? '–' : `${p.groundwater(n(depth, 2))} · ${p.moisture[groundwaterClass(depth)]}`,
        fits: depth === null ? null : agrees(MOISTURE_CLASSES, plants, groundwaterClass(depth)),
      });
    }
    if (data.reaction) {
      const plants = reactionClass(data.reaction.mean);
      rows.push({
        id: 'reaction', plants: `${n(data.reaction.mean)} · ${p.reaction[plants]}`,
        measured: ph === null ? '–' : `${p.ph(n(ph))} · ${p.reaction[phClass(ph)]}`,
        fits: ph === null ? null : agrees(REACTION_CLASSES, plants, phClass(ph)),
      });
    }
    if (data.nutrients) rows.push({ id: 'nutrients', plants: `${n(data.nutrients.mean)} · ${p.nutrients[nutrientClass(data.nutrients.mean)]}`, measured: '–', fits: null });
    body = (
      <>
        <DataTable
          stack
          caption={p.title}
          rows={rows}
          rowKey={(r) => r.id}
          columns={[
            { key: 'what', label: p.what, render: (r) => <strong>{p.kinds[r.id]}</strong> },
            { key: 'plants', label: p.plants, render: (r) => r.plants },
            { key: 'measured', label: p.measured, render: (r) => r.measured },
            { key: 'fits', label: p.fits, render: (r) => (r.fits === null ? '–' : <StatusBadge status={r.fits ? 'good' : 'attention'} label={r.fits ? p.yes : p.no} />) },
          ]}
        />
        <p className="muted small">
          <Detail>{p.basis(data.matched, data.total, String(Number(day.slice(0, 4)) - 9))}{' '}</Detail>
          <a href="https://doi.org/10.1111/jvs.13168" target="_blank" rel="noreferrer">{p.credit}</a>
        </p>
      </>
    );
  }
  return (
    <section className="section" aria-labelledby="planten-zeggen">
      <h2 id="planten-zeggen">{p.title}</h2>
      {body}
    </section>
  );
}
