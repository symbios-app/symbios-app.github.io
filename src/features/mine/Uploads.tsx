// Eigen metingen: uploaden, controleren en als grafiek bij de plek tonen.
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { aggregate, stepFor, within, type Step } from '../../../shared/aggregate';
import { readMeasurements, type CsvResult } from '../../../shared/csv';
import { download } from '../../charts/export';
import TimeChart from '../../charts/TimeChart';
import { axisTitle, formatDate, formatValue, unitText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { addUpload, removeUpload, uploads, useDefaults, type Upload } from '../../data/local';
import type { Area } from '../../data/types';
import { Button, ChartFrame, DataTable, SourceInfo } from '../../ui/components';
import { PeriodPicker, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import { today } from '../dashboard/useSources';

const MAX_BYTES = 2_000_000;

function UploadChart({ item, step }: { item: Upload; step: Step | 'auto' }) {
  const t = useMessages();
  const locale = useLocale();
  // Eigen metingen kunnen ouder zijn dan de open bronnen: de keuze loopt over de hele upload.
  const [own, setOwn] = usePeriodParam(`tijd-${item.id}`);
  const firstPoint = item.points[0]?.observed_at.slice(0, 10) ?? HISTORY_START;
  const lastPoint = item.points.at(-1)?.observed_at.slice(0, 10) ?? '';
  const first = firstPoint < HISTORY_START ? firstPoint : HISTORY_START;
  const yesterday = addDays(today(), -1);
  const last = lastPoint > yesterday ? lastPoint : yesterday;
  // Zonder keuze de standaardperiode tot de laatste meting (een grafiek van één dag is één punt: dan een week).
  const standard = useDefaults().period;
  const fallback = standard === 'day' ? 'week' : standard;
  const period = resolvePeriod(own, first, lastPoint || yesterday, fallback);
  const chosen = step === 'auto' ? stepFor(period) : step;
  const buckets = aggregate(within(item.points, period), chosen, 'mean');
  const title = `${item.name}${item.unit ? ` (${unitText(item.unit, locale)})` : ''}`;
  return (
    <ChartFrame
      title={title}
      controls={<PeriodPicker value={own} onChange={setOwn} period={period} first={first} last={last} about={title} fallback={fallback} />}
      csv={{ name: item.name, rows: [[t.dash.date, item.name, t.data.source], ...buckets.map((b) => [b.date, +b.value.toFixed(4), t.upload.own])] }}
      table={(
        <div className="tall">
          <DataTable caption={title} rows={[...buckets].reverse()} rowKey={(b) => b.date}
            columns={[
              { key: 'date', label: t.dash.date, render: (b) => formatDate(b.date, chosen, locale) },
              { key: 'value', label: t.dash.average, align: 'right', render: (b) => formatValue(b.value, item.unit, 2, locale) },
            ]} />
        </div>
      )}
      footer={(
        <div className="row">
          <SourceInfo updated={item.points.at(-1)?.observed_at} kind="own" />
          <Button variant="ghost" aria-label={t.upload.remove(item.name)} onClick={() => removeUpload(item.id)}>{t.mine.remove}</Button>
        </div>
      )}
    >
      <TimeChart title={title} yLabel={axisTitle(item.name, item.unit, locale)} series={[{ id: item.id, label: item.name, points: buckets.map((b) => ({ date: b.date, value: b.value })) }]} step={chosen} unit={item.unit} digits={2} />
    </ChartFrame>
  );
}

export default function Uploads({ area, step }: { area: Area; step: Step | 'auto' }) {
  const t = useMessages();
  const u = t.upload;
  const locale = useLocale();
  const items = uploads.use().filter((x) => x.ref === area.ref);
  const [result, setResult] = useState<CsvResult | null>(null);
  const [problem, setProblem] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [inputKey, setInputKey] = useState(0);

  const read = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setResult(null);
    setProblem('');
    if (!file) return;
    if (file.size > MAX_BYTES) return setProblem(u.tooBig);
    setResult(readMeasurements(await file.text(), today()));
    setName((current) => current || file.name.replace(/\.[^.]+$/, '').slice(0, 60));
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!result?.points.length || !name.trim()) return;
    const stored = addUpload({ ref: area.ref, area: area.name, name: name.trim(), unit: unit.trim(), uploaded: today(), points: result.points });
    setProblem(stored ? '' : u.full);
    setResult(null);
    setName('');
    setUnit('');
    setInputKey((k) => k + 1);
  };

  return (
    <section className="section" aria-labelledby="eigen">
      <h2 id="eigen">{u.title}</h2>
      <p className="muted">{u.text}</p>
      <div><Button variant="ghost" onClick={() => download('symbios-voorbeeld.csv', new Blob(['datum;waarde\r\n2026-05-01;6,4\r\n2026-05-15;6,1\r\n'], { type: 'text/csv' }))}>{u.template}</Button></div>
      <form className="card inline-form" onSubmit={save} aria-label={u.title}>
        <label className="field">
          <span>{u.file}</span>
          <input key={inputKey} className="input file" type="file" accept=".csv,.txt,text/csv" onChange={read} />
        </label>
        <label className="field">
          <span>{u.name}</span>
          <input className="input" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>{u.unit}</span>
          <input className="input" maxLength={20} value={unit} onChange={(e) => setUnit(e.target.value)} />
        </label>
        <Button type="submit" disabled={!result?.points.length}>{u.save}</Button>
      </form>
      <div role="status">
        {problem && <p className="notice">{problem}</p>}
        {result && (
          <>
            <p>{result.points.length ? u.found(result.points.length, formatDate(result.points[0].observed_at, 'day', locale), formatDate(result.points.at(-1)!.observed_at, 'day', locale)) : u.nothing}</p>
            {result.tooMany && <p className="notice">{u.tooMany}</p>}
            {result.skipped > 0 && (
              <>
                <p className="small">{u.skipped(result.skipped)}</p>
                <ul className="small">{result.errors.map((error) => <li key={error.line}>{u.line(error.line)}: {u.reasons[error.reason]}</li>)}</ul>
              </>
            )}
          </>
        )}
      </div>
      <div className="grid chartgrid">
        {items.map((item) => <UploadChart key={item.id} item={item} step={step} />)}
      </div>
    </section>
  );
}
