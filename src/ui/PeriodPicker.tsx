// Periodekeuze voor één grafiek: een vaste lengte (standaard uit Instellingen → Geavanceerd) of eigen data.
// De keuze staat in de URL (`usePeriodParam`), net als alle andere keuzes.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { RANGE_IDS, choiceText, parseChoice, periodOf, type Period, type PeriodChoice, type RangeId } from '../../shared/aggregate';
import { spanText } from '../charts/format';
import { useLocale, useMessages } from '../app/preferences';

const ORDER: RangeId[] = ['week', 'month', 'year', '5year', 'all'];
/**
 * De standaardperiode voor een grafiek: een maandreeks minstens een jaar (anders staat er hooguit één punt), een
 * jaarreeks alles.
 */
export function chartRange(choice: RangeId, frequency: 'day' | 'month' | 'year'): RangeId {
  if (frequency === 'year') return 'all';
  if (frequency === 'month' && ORDER.indexOf(choice) < ORDER.indexOf('year')) return 'year';
  return choice;
}

/** Een periodekeuze in de URL onder `key`; `null` = de standaard. */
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

export function PeriodPicker({ value, onChange, period, first, last, about, ranges = RANGE_IDS, fallback = 'year', shown, span = true, reset }: {
  /** `null` = de standaard (`fallback`). */
  value: PeriodChoice | null;
  onChange: (choice: PeriodChoice | null) => void;
  /** De periode die nu getoond wordt (begin van "eigen data"). */
  period: Period;
  first: string;
  last: string;
  /** Waar de keuze over gaat (voor schermlezers), bv. de titel van de grafiek. */
  about?: string;
  ranges?: RangeId[];
  /** De lengte die geldt als er niets gekozen is (standaard een jaar). */
  fallback?: RangeId;
  /** Wat de grafiek echt toont (van de eerste tot de laatste waarde, zie `spanText`); anders de gekozen periode. */
  shown?: string;
  /** De data naast de keuze tonen (uit als het kader ze al onder de titel zet). */
  span?: boolean;
  /**
   * De naam van de standaard die bovenaan de pagina gekozen is ("Week"): een eigen keuze heet dan "Aangepast", met
   * een knop terug.
   */
  reset?: string;
}) {
  const t = useMessages();
  const locale = useLocale();
  const selected = value?.range ?? fallback;
  const pick = (range: string) => {
    if (range === 'custom') onChange({ range, from: period.from, to: period.to });
    else onChange(range === fallback ? null : { range: range as RangeId, from: '', to: '' });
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
          {ranges.map((range) => <option key={range} value={range}>{t.dash.ranges[range]}</option>)}
        </select>
      </label>
      {reset && value && (
        <>
          <span className="tag tag-adjusted">{t.dash.adjusted}</span>
          <button type="button" className="button button-ghost" onClick={() => onChange(null)}>{t.dash.backTo(reset)}</button>
        </>
      )}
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
      ) : span && (
        <span className="muted small num">{shown ?? spanText(period.from, period.to, 'day', locale)}</span>
      )}
    </div>
  );
}
