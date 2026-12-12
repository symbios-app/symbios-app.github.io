// Maatregelen legt de gebruiker zelf vast; er is geen open bron voor.
import { useState, type FormEvent } from 'react';
import { addDays } from '../../../shared/dates';
import { windowMean } from '../../../shared/score';
import { formatDate, formatNumber, shownAs, unitText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { addMeasureItem, removeMeasureItem, shareMeasure, type MeasureItem } from '../../data/items';
import type { MeasureKind, Series, VariableId } from '../../data/types';
import { OwnerSelect, OwnerTag, ShareSelect, useAccountError } from '../account/Owner';
import { VARIABLES } from '../../data/variables';
import { Button, DataTable, Select } from '../../ui/components';
import { today } from './useSources';

/** Jaargemiddelde vóór en na een datum; null als een van beide jaren niet gemeten is. */
export function beforeAfter(series: Series, date: string) {
  const first = series.points[0]?.observed_at;
  const last = series.points.at(-1)?.observed_at;
  if (!first || !last || addDays(date, -330) < first || addDays(date, 330) > last) return null;
  const before = windowMean(series.points, addDays(date, -366), addDays(date, -1));
  const after = windowMean(series.points, date, addDays(date, 365));
  return before !== null && after !== null ? { before, after } : null;
}

const EFFECT: VariableId[] = ['groundwater', 'soilMoisture', 'ammonia', 'observations'];
const KINDS: MeasureKind[] = ['mowing', 'sodCutting', 'rewetting', 'grazing', 'thinning', 'other'];

export default function ManagementTab({ areaRef, measures, series }: { areaRef: string; measures: MeasureItem[]; series: Series[] }) {
  const t = useMessages();
  const locale = useLocale();
  // Getallen in de gekozen eenheid (°F, Beaufort …); de eenheid staat in de naamkolom. Het verschil ook in die eenheid.
  const shown = (v: number, series: Series) => shownAs(v, series.unit, VARIABLES[series.variable].digits);
  const shownNumber = (v: number, series: Series) => formatNumber(shown(v, series).value, shown(v, series).digits, locale);
  const shownChange = (before: number, after: number, series: Series) =>
    formatNumber(shown(after, series).value - shown(before, series).value, shown(after, series).digits, locale, true);
  const [date, setDate] = useState('');
  const [kind, setKind] = useState<MeasureKind>('mowing');
  const [note, setNote] = useState('');
  const [chosen, setChosen] = useState('');
  const [owner, setOwner] = useState('');
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();
  const newest = [...measures].reverse();
  const measure = newest.find((m) => m.id === chosen) ?? newest[0];
  const rows = measure ? series.filter((s) => EFFECT.includes(s.variable)).flatMap((s) => {
    const result = beforeAfter(s, measure.date);
    return result ? [{ series: s, ...result }] : [];
  }) : [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!date) return;
    setError(null);
    addMeasureItem(areaRef, { date, kind, note }, owner || null).then(() => {
      setDate('');
      setNote('');
    }, (err) => setError(message(err)));
  };

  return (
    <div className="page">
      <section className="section" aria-labelledby="tijdlijn">
        <h2 id="tijdlijn">{t.dash.timeline}</h2>
        <p className="muted">{t.dash.timelineText}</p>
        <form className="card inline-form" onSubmit={submit} aria-label={t.dash.addMeasure}>
          <label className="field">
            <span>{t.dash.measureDate}</span>
            <input className="input" type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <Select<MeasureKind> label={t.dash.measureKind} value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: t.measureKinds[k] }))} />
          <label className="field grow">
            <span>{t.dash.measureNote}</span>
            <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          </label>
          <OwnerSelect value={owner} onChange={setOwner} />
          <Button type="submit">{t.dash.save}</Button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}
        {newest.length === 0 ? <p className="muted">{t.dash.noMeasures}</p> : (
          <ol className="timeline">
            {newest.map((m) => (
              <li key={m.id} className={m.id === measure?.id ? 'on' : undefined}>
                <time dateTime={m.date}>{formatDate(m.date, 'day', locale)}</time>
                <strong>{t.measureKinds[m.kind]}</strong>
                <span className="muted">{m.note}</span>
                <OwnerTag item={m} />
                <ShareSelect item={m} label={`${t.measureKinds[m.kind]} ${formatDate(m.date, 'day', locale)}`} onShare={(groupId) => shareMeasure(m, groupId)} />
                <Button variant="ghost" aria-label={t.dash.removeLabel(`${t.measureKinds[m.kind]} ${formatDate(m.date, 'day', locale)}`)} onClick={() => { removeMeasureItem(m).catch((err) => setError(message(err))); }}>{t.dash.remove}</Button>
              </li>
            ))}
          </ol>
        )}
      </section>

      {measure && (
        <section className="section" aria-labelledby="effect">
          <h2 id="effect">{t.dash.effectTitle}</h2>
          <p className="muted">{t.dash.effectText}</p>
          <div className="row">
            <Select
              label={t.dash.chooseMeasure}
              value={measure.id}
              onChange={setChosen}
              options={newest.map((m) => ({ value: m.id, label: `${formatDate(m.date, 'day', locale)} – ${t.measureKinds[m.kind]}` }))}
            />
          </div>
          {rows.length ? (
            <DataTable
              stack
              caption={t.dash.effectTitle}
              rows={rows}
              rowKey={(r) => r.series.variable}
              columns={[
                { key: 'name', label: t.dash.variable, render: (r) => `${t.variables[r.series.variable].name}${r.series.unit ? ` (${unitText(r.series.unit, locale)})` : ''}` },
                { key: 'before', label: t.dash.before, align: 'right', render: (r) => shownNumber(r.before, r.series) },
                { key: 'after', label: t.dash.after, align: 'right', render: (r) => shownNumber(r.after, r.series) },
                { key: 'change', label: t.dash.change, align: 'right', render: (r) => shownChange(r.before, r.after, r.series) },
              ]}
            />
          ) : <p className="muted">{t.dash.tooRecent}</p>}
        </section>
      )}
    </div>
  );
}
