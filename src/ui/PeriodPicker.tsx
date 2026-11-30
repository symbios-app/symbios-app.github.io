// Periodekeuze voor één grafiek: een vaste lengte of eigen data, en desgewenst "zoals de periodebalk".
// De keuze staat in de URL (`usePeriodParam`), net als alle andere keuzes.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { RANGE_IDS, choiceText, parseChoice, periodOf, type Period, type PeriodChoice, type RangeId } from '../../shared/aggregate';
import { formatDate } from '../charts/format';
import { useLocale, useMessages } from '../app/preferences';

/** Een periodekeuze in de URL onder `key`; `null` = de standaard (of "zoals de periodebalk"). */
export function usePeriodParam(key: string) {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key);
  const choice = useMemo(() => parseChoice(raw), [raw]);
  const set = (next: PeriodChoice | null) => setParams((previous) => {
    const out = new URLSearchParams(previous);
    if (next) out.set(key, choiceText(next));
    else out.delete(key);
    return out;
  }, { replace: true, preventScrollReset: true });
  return [choice, set] as const;
}

/** De periode die bij een keuze hoort; zonder keuze `fallback`. */
export function resolvePeriod(choice: PeriodChoice | null, first: string, last: string, fallback: Period | RangeId): Period {
  if (choice) return periodOf(choice.range, first, last, choice.from, choice.to);
  return typeof fallback === 'string' ? periodOf(fallback, first, last) : fallback;
}

export function PeriodPicker({ value, onChange, period, first, last, about, inherit = false, ranges = RANGE_IDS, fallback }: {
  /** `null` = de standaard: "zoals de periodebalk" als `inherit`, anders `fallback`. */
  value: PeriodChoice | null;
  onChange: (choice: PeriodChoice | null) => void;
  /** De periode die nu getoond wordt (begin van "eigen data"). */
  period: Period;
  first: string;
  last: string;
  /** Waar de keuze over gaat (voor schermlezers), bv. de titel van de grafiek. */
  about?: string;
  inherit?: boolean;
  ranges?: RangeId[];
  /** Zonder `inherit`: de lengte die geldt als er niets gekozen is. */
  fallback?: RangeId;
}) {
  const t = useMessages();
  const locale = useLocale();
  const selected = value?.range ?? (inherit ? '' : fallback ?? 'year');
  const pick = (range: string) => {
    if (range === '') onChange(null);
    else if (range === 'custom') onChange({ range, from: period.from, to: period.to });
    else onChange(!inherit && range === fallback ? null : { range: range as RangeId, from: '', to: '' });
  };
  const setDate = (part: 'from' | 'to', date: string) => {
    if (date) onChange({ range: 'custom', from: period.from, to: period.to, [part]: date });
  };
  const context = about ? <span className="visually-hidden"> ({about})</span> : null;

  return (
    <div className="period-picker">
      <label className="field">
        <span>{t.dash.period}{context}</span>
        <select className="select select-small" value={selected} onChange={(e) => pick(e.target.value)}>
          {inherit && <option value="">{t.dash.sameAsBar}</option>}
          {ranges.map((range) => <option key={range} value={range}>{t.dash.ranges[range]}</option>)}
        </select>
      </label>
      {value?.range === 'custom' ? (
        <>
          <label className="field">
            <span>{t.dash.from}{context}</span>
            <input className="input select-small" type="date" min={first} max={last} value={period.from} onChange={(e) => setDate('from', e.target.value)} />
          </label>
          <label className="field">
            <span>{t.dash.to}{context}</span>
            <input className="input select-small" type="date" min={first} max={last} value={period.to} onChange={(e) => setDate('to', e.target.value)} />
          </label>
        </>
      ) : (value || !inherit) && (
        <span className="muted small num">{formatDate(period.from, 'day', locale)} – {formatDate(period.to, 'day', locale)}</span>
      )}
    </div>
  );
}
