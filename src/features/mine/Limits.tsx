// Waarschuwingsgrenzen van één plek: instellen en de huidige stand.
import { useState, type FormEvent } from 'react';
import { localToday } from '../../../shared/dates';
import { breached, recentValue, type Operator } from '../../../shared/threshold';
import { formatDate, formatValue, fromShown, unitText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { upperFirst } from '../../i18n';
import { addThresholdItem, removeThresholdItem, shareThreshold, useThresholdItems } from '../../data/items';
import type { Threshold } from '../../data/local';
import { OwnerSelect, OwnerTag, ShareSelect, useAccountError } from '../account/Owner';
import type { Area, Series, VariableId } from '../../data/types';
import { VARIABLES, VARIABLE_IDS } from '../../data/variables';
import { Button, Select, StatusBadge } from '../../ui/components';
import { onlyOnClimateTab } from '../dashboard/useSources';

export const LIMITABLE = VARIABLE_IDS.filter((id) => VARIABLES[id].frequency !== 'year' && !onlyOnClimateTab(id));

export function useRuleText() {
  const t = useMessages();
  const locale = useLocale();
  return (rule: Threshold) => `${t.variables[rule.variable].name} ${rule.operator === 'above' ? t.limits.above : t.limits.below} ${formatValue(rule.limit, VARIABLES[rule.variable].unit, VARIABLES[rule.variable].digits, locale)}`;
}

/**
 * De huidige stand van een grens, of null zolang er geen metingen zijn. Een grens geldt alleen bij een actuele
 * meting (hoogstens een week oud); anders is `fresh` false en wordt er niets overschreden.
 */
export function standOf(rule: Threshold, series: Series | undefined, today = localToday()) {
  const recent = series ? recentValue(series.points, VARIABLES[rule.variable].aggregate, today) : null;
  return recent ? { ...recent, breached: recent.fresh && breached(recent.value, rule.operator, rule.limit) } : null;
}

export default function Limits({ area, series }: { area: Area; series: Partial<Record<VariableId, Series>> }) {
  const t = useMessages();
  const l = t.limits;
  const locale = useLocale();
  const text = useRuleText();
  const all = useThresholdItems();
  const rules = all.filter((r) => r.ref === area.ref);
  const [variable, setVariable] = useState<VariableId>('groundwater');
  const [operator, setOperator] = useState<Operator>('above');
  const [value, setValue] = useState('');
  const [owner, setOwner] = useState('');
  const [error, setError] = useState<string | null>(null);
  const message = useAccountError();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const typed = Number(value.replace(',', '.'));
    if (value.trim() === '' || !Number.isFinite(typed)) return;
    // Ingevuld in de gekozen eenheid (°F …), bewaard in de interne (°C …).
    const limit = +fromShown(typed, VARIABLES[variable].unit).toFixed(4);
    setError(null);
    addThresholdItem({ ref: area.ref, area: area.name, variable, operator, limit }, owner || null)
      .then(() => setValue(''), (err) => setError(message(err)));
  };

  return (
    <section className="section" aria-labelledby="drempels">
      <h2 id="drempels">{l.title}</h2>
      <p className="muted">{t.mine.thresholdsText}</p>
      <form className="card inline-form" onSubmit={submit} aria-label={l.add}>
        <Select<VariableId> label={l.variable} value={variable} onChange={setVariable} options={LIMITABLE.map((id) => ({ value: id, label: `${t.variables[id].name}${VARIABLES[id].unit ? ` (${unitText(VARIABLES[id].unit, locale)})` : ''}` }))} />
        <Select<Operator> label={l.operator} value={operator} onChange={setOperator} options={[{ value: 'above', label: upperFirst(l.above) }, { value: 'below', label: upperFirst(l.below) }]} />
        <label className="field">
          <span>{l.value}</span>
          <input className="input" inputMode="decimal" required pattern="-?[0-9]+([.,][0-9]+)?" value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <OwnerSelect value={owner} onChange={setOwner} />
        <Button type="submit">{l.add}</Button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {rules.length === 0 ? <p className="muted">{l.none}</p> : (
        <ul className="rules">
          {rules.map((rule) => {
            const stand = standOf(rule, series[rule.variable]);
            return (
              <li key={rule.id}>
                <StatusBadge status={!stand || !stand.fresh ? 'unknown' : stand.breached ? 'poor' : 'good'} label={!stand ? t.mine.noValue : !stand.fresh ? t.mine.notCurrent : stand.breached ? t.mine.breached : t.mine.fine} />
                <span>{text(rule)}</span>
                {stand && !stand.fresh && <span className="muted small">{t.mine.lastMeasured(formatDate(stand.until, 'day', locale))}</span>}
                {stand?.fresh && (
                  <span className="muted small num">
                    {l.now(formatValue(stand.value, VARIABLES[rule.variable].unit, VARIABLES[rule.variable].digits, locale), formatDate(stand.until, 'day', locale))}
                  </span>
                )}
                <OwnerTag item={rule} />
                <ShareSelect item={rule} label={text(rule)} onShare={(groupId) => shareThreshold(rule, groupId)} />
                <Button variant="ghost" aria-label={`${t.mine.remove}: ${text(rule)}`} onClick={() => { removeThresholdItem(rule).catch((err) => setError(message(err))); }}>{t.mine.remove}</Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Op het overzicht alleen wat nu overschreden wordt. */
export function Warnings({ areaRef, series }: { areaRef: string; series: Partial<Record<VariableId, Series>> }) {
  const t = useMessages();
  const text = useRuleText();
  const hit = useThresholdItems().filter((r) => r.ref === areaRef && standOf(r, series[r.variable])?.breached);
  if (!hit.length) return null;
  return (
    <div role="status" className="grid">
      {hit.map((rule) => <p key={rule.id} className="notice">{t.limits.warning(text(rule))}</p>)}
    </div>
  );
}
