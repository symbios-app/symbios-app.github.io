// Exporteren naar Excel: alle reeksen van één plek in één werkboek, met per reeks de bron.
import { useMemo, useState } from 'react';
import type { Step } from '../../../shared/aggregate';
import { localToday } from '../../../shared/dates';
import { useLocale, useMessages } from '../../app/preferences';
import { useAsync } from '../../app/useAsync';
import { unitText } from '../../charts/format';
import { download, fileName } from '../../charts/export';
import { XLSX_TYPE, xlsx } from '../../charts/xlsx';
import { resolveArea } from '../../data/areas';
import type { Area } from '../../data/types';
import { HISTORY_START } from '../../data/live/weather';
import { Button, ErrorState, Loading, Segmented, Spinner } from '../../ui/components';
import { useSources, type Sources } from '../dashboard/useSources';
import { exportable, workbook } from './workbook';

const STEPS: Step[] = ['day', 'week', 'month', 'year'];

function Export({ area, onOther }: { area: Area; onOther: () => void }) {
  const t = useMessages();
  const x = t.tools.excel;
  const locale = useLocale();
  const today = localToday();
  const sources: Sources = useSources(area, '', { climate: true });
  const [step, setStep] = useState<Step>('month');
  const [from, setFrom] = useState(HISTORY_START);
  const [to, setTo] = useState(today);
  const period = useMemo(() => ({ from: from <= to ? from : to, to: from <= to ? to : from }), [from, to]);
  const groups = Object.entries(sources.groups).filter(([id]) => id !== 'satellite');
  const loading = groups.filter(([, g]) => g.loading).length > 0;
  const failed = groups.filter(([, g]) => !g.loading && g.error).map(([id]) => x.groups[id as keyof typeof x.groups]);
  const ids = exportable(sources.series, period);

  const save = () => {
    const sheets = workbook(sources.series, {
      step, period, today, texts: x.sheet, place: { name: area.name, ref: area.ref },
      names: (id) => t.variables[id].name, unitText: (unit) => unitText(unit, locale),
    });
    download(fileName(`${area.name}-${period.from}-${period.to}`, 'xlsx'), new Blob([xlsx(sheets)], { type: XLSX_TYPE }));
  };

  return (
    <section className="section" aria-labelledby="export">
      <div className="section-head">
        <h2 id="export">{x.place}: {area.name}</h2>
        <Button variant="ghost" onClick={onOther}>{x.otherPlace}</Button>
      </div>
      <div className="tool-controls">
        <Segmented label={x.step} value={step} onChange={setStep} options={STEPS.map((value) => ({ value, label: x.sheet.steps[value] }))} />
        <label className="field">
          <span>{t.dash.from}</span>
          <input className="input" type="date" min={HISTORY_START} max={today} value={from} onChange={(e) => setFrom(e.target.value || HISTORY_START)} />
        </label>
        <label className="field">
          <span>{t.dash.to}</span>
          <input className="input" type="date" min={HISTORY_START} max={today} value={to} onChange={(e) => setTo(e.target.value || today)} />
        </label>
      </div>
      <div className="tool-status" aria-live="polite">
        {loading ? <Spinner label={x.loading} size="s" /> : null}
        <p>{ids.length ? x.ready(ids.length) : loading ? '' : x.nothing}</p>
        {ids.length > 0 && <p className="muted small">{ids.map((id) => t.variables[id].name).join(' · ')}</p>}
        {loading && ids.length > 0 && <p className="muted small">{x.still}</p>}
        {failed.length > 0 && <p className="muted small">{x.failed(failed.join(', '))}</p>}
      </div>
      <div><Button onClick={save} disabled={!ids.length}>{x.download}</Button></div>
    </section>
  );
}

export default function ExcelTool({ place, onOther }: { place: { ref: string; name?: string }; onOther: () => void }) {
  const { data: area, error, retry } = useAsync(`gebied:${place.ref}:${place.name ?? ''}`, () => resolveArea(place.ref, place.name));
  if (error) return <ErrorState message={error} onRetry={retry} level={2} />;
  if (!area) return <Loading />;
  return <Export key={area.ref} area={area} onOther={onOther} />;
}
