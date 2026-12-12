// Twee of drie plekken naast elkaar, of twee jaren van dezelfde plek, met een korte uitleg van het verschil.
// Alle keuzes staan in de URL.
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { contrast } from '../../../shared/contrast';
import { monthStart, monthly, type Month } from '../../../shared/monthly';
import { CAMS_EUROPE, insideBox } from '../../../shared/region';
import TimeChart from '../../charts/TimeChart';
import { formatDate, formatNumber, formatValue, unitText, variableAxis } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import { useTitle } from '../../app/useTitle';
import { areaPath, pointRef, resolveArea, type Place } from '../../data/areas';
import { useFollowedAreas } from '../../data/items';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLE_IDS, VARIABLES } from '../../data/variables';
import { Button, ChartFrame, DataTable, EmptyState, Loading, Segmented, Select, SourceInfo, useDetails } from '../../ui/components';
import { PeriodPicker, resolvePeriod, usePeriodParam } from '../../ui/PeriodPicker';
import { addDays } from '../../../shared/dates';
import { HISTORY_START } from '../../data/live/weather';
import { today } from '../dashboard/useSources';
import { loadVariable } from './loadVariable';
import PlaceSearch from '../explore/PlaceSearch';
import { KIND_OF, distanceKm, explain, type Caveat, type Explanation } from './explain';

/** Alle meetwaarden met maandwaarden (de soortenlijst per jaar niet). */
const CHOICES: VariableId[] = VARIABLE_IDS.filter((id) => VARIABLES[id].frequency !== 'year');
const SLOTS = [1, 2, 3] as const;

type Item = { ref: string; name?: string };
const encode = (items: Item[]) => items.map((i) => (i.name ? `${i.ref}!${i.name}` : i.ref));
const decode = (values: string[]): Item[] => values.slice(0, 3).map((v) => {
  const [ref, name] = v.split('!');
  return { ref, name };
});

/** Een geladen plek; `slot` is zijn plaats in de keuze (kleur en lijn), ook als een andere plek nog laadt of faalt. */
type Loaded = { ref: string; name: string; slot: (typeof SLOTS)[number]; months: Month[]; series: Series; centre: { lat: number; lon: number } };
type Failed = { ref: string; name: string; failed: true };

/** Elke plek apart laden en tonen zodra hij binnen is; antwoorden van een eerdere keuze tellen niet mee. */
function useEach<T>(key: string, count: number, load: (i: number) => Promise<T>) {
  const [state, setState] = useState<{ key: string; done: Record<number, T> }>({ key, done: {} });
  useEffect(() => {
    let current = true;
    for (let i = 0; i < count; i++) {
      void load(i).then((value) => {
        if (current) setState((s) => ({ key, done: { ...(s.key === key ? s.done : {}), [i]: value } }));
      });
    }
    return () => { current = false; };
    // `load` en `count` horen bij `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const done = state.key === key ? state.done : {};
  return Array.from({ length: count }, (_, i): T | undefined => done[i]);
}
const MONTHS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'];

/** Maanden binnen een jaar uit de URL (`maanden=4-9`); standaard het hele jaar. */
export function monthSpan(text: string | null): [string, string] {
  const [a, b] = (text ?? '').split('-').map(Number);
  const ok = (n: number) => Number.isInteger(n) && n >= 1 && n <= 12;
  return ok(a) && ok(b) && a <= b ? [MONTHS[a - 1], MONTHS[b - 1]] : ['01', '12'];
}

export default function Compare() {
  const t = useMessages();
  const c = t.compare;
  const locale = useLocale();
  useTitle(c.title);
  const [params, setParams] = useSearchParams();
  const list = useFollowedAreas();
  const details = useDetails();

  const mode = params.get('modus') === 'jaren' ? 'periods' : 'areas';
  const items = decode(params.getAll('plek'));
  const variable = CHOICES.find((id) => id === params.get('v')) ?? 'temperature';
  const thisYear = Number(today().slice(0, 4));
  const years = Array.from({ length: thisYear - 2016 + 1 }, (_, i) => String(thisYear - i));
  const yearA = years.includes(params.get('jaar') ?? '') ? params.get('jaar')! : String(thisYear - 1);
  const yearB = years.includes(params.get('met') ?? '') ? params.get('met')! : String(thisYear - 2);
  // De tijd: bij plekken een periode (standaard alles), bij twee jaren welke maanden.
  const [span, setSpan] = usePeriodParam('periode');
  const last = addDays(today(), -1);
  const period = useMemo(() => resolvePeriod(span, HISTORY_START, last, 'all'), [span, last]);
  const [monthFrom, monthTo] = monthSpan(params.get('maanden'));
  const monthName = (mm: string) => new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(new Date(`2024-${mm}-01T00:00:00Z`));
  const setMonths = (from: string, to: string) => update((p) => {
    const [a, b] = from <= to ? [from, to] : [to, from];
    if (a === '01' && b === '12') p.delete('maanden');
    else p.set('maanden', `${Number(a)}-${Number(b)}`);
  });

  const update = (change: (p: URLSearchParams) => void) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    change(next);
    return next;
  }, { replace: true, preventScrollReset: true });
  const setItems = (next: Item[]) => update((p) => {
    p.delete('plek');
    for (const value of encode(next)) p.append('plek', value);
  });
  const add = (item: Item) => { if (items.length < 3 && !items.some((i) => i.ref === item.ref)) setItems([...items, item]); };

  const used = mode === 'periods' ? items.slice(0, 1) : items;
  const key = `${variable}|${used.map((i) => i.ref).join('|')}`;
  const data = useEach(key, used.length, async (i): Promise<Loaded | Failed> => {
    const item = used[i];
    let name = item.name ?? item.ref.split('~')[1];
    try {
      const area = await resolveArea(item.ref, item.name);
      name = area.name;
      const series = await loadVariable(area, variable);
      const info = VARIABLES[variable];
      return { ref: item.ref, name, slot: SLOTS[i], series, centre: area.centre, months: monthly(series.points, info.aggregate, today(), info.frequency === 'month' ? 'month' : 'day') };
    } catch {
      return { ref: item.ref, name, failed: true };
    }
  });
  const nameOf = (item: Item, i: number) => data[i]?.name ?? item.name ?? item.ref.split('~')[1];
  const waiting = used.filter((_, i) => data[i] === undefined);
  const ok = data.filter((d): d is Loaded => !!d && !('failed' in d));
  const failed = data.filter((d): d is Failed => !!d && 'failed' in d);
  const info = VARIABLES[variable];
  const label = `${t.variables[variable].name}${info.unit ? ` (${unitText(info.unit, locale)})` : ''}`;
  const number = (v: number | null) => (v === null ? '–' : formatValue(v, info.unit, info.digits, locale));

  const lines = useMemo(() => {
    if (mode === 'periods') {
      const one = ok[0];
      if (!one) return [];
      // Beide jaren op dezelfde as: elk jaar op de maanden van het eerste gekozen jaar leggen.
      const inSpan = (m: Month) => m.month.slice(5) >= monthFrom && m.month.slice(5) <= monthTo;
      return [yearA, yearB].map((year, i) => ({
        id: year, label: year, slot: SLOTS[i],
        points: one.months.flatMap((m) => (m.month.startsWith(year) && inSpan(m) && m.value !== null ? [{ date: monthStart(`${yearA}-${m.month.slice(5)}`), value: m.value }] : [])),
      }));
    }
    const [from, to] = [period.from.slice(0, 7), period.to.slice(0, 7)];
    return ok.map((d) => ({
      id: d.ref, label: d.name, slot: d.slot,
      points: d.months.flatMap((m) => (m.value === null || m.month < from || m.month > to ? [] : [{ date: monthStart(m.month), value: m.value }])),
    }));
  }, [ok, mode, yearA, yearB, monthFrom, monthTo, period]);

  const summary = lines.map((line) => {
    const values = line.points.map((p) => p.value);
    return {
      label: line.label,
      slot: line.slot,
      mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
      total: values.length ? values.reduce((a, b) => a + b, 0) : null,
      min: values.length ? Math.min(...values) : null,
      max: values.length ? Math.max(...values) : null,
      n: values.length,
    };
  });
  const dates = [...new Set(lines.flatMap((l) => l.points.map((p) => p.date)))].sort();

  // De uitleg: bij plekken elke plek tegenover de eerste, bij twee jaren het gekozen jaar tegenover het andere.
  const e = c.explain;
  const toMonths = (line: (typeof lines)[number]) => line.points.map((p) => ({ month: p.date.slice(0, 7), value: p.value }));
  const value = (v: number) => formatValue(v, info.unit, info.digits, locale);
  const caveatsFor = (first: Loaded, other: Loaded): Caveat[] => {
    if (variable === 'groundwater') return [{ id: 'wells' }];
    if (!info.resolution_m || info.resolution_m < 1000) return [];
    // Buiten Europa rekent CAMS met het wereldmodel van ongeveer 45 km.
    const km = info.source === 'cams' && [first, other].some((d) => !insideBox(d.centre.lat, d.centre.lon, CAMS_EUROPE)) ? 45 : info.resolution_m / 1000;
    return [{ id: distanceKm(first.centre, other.centre) < km ? 'sameCell' : 'model', km }];
  };
  const explanations: { key: string; title: string | null; text: Explanation | string }[] = [];
  const input = { kind: KIND_OF[variable], value, details, number: (v: number, d: number) => formatNumber(v, d, locale), monthName: (m: number) => monthName(String(m).padStart(2, '0')) };
  if (mode === 'periods' && lines.length === 2) {
    explanations.push({ key: 'jaren', title: null, text: explain(contrast(toMonths(lines[1]), toMonths(lines[0]), 'years'), { ...input, a: yearB, b: yearA, mode: 'years', caveats: [] }, e) });
  } else if (mode === 'areas' && lines.length >= 2 && ok[0].slot === 1) {
    // Elke plek tegenover de eerste gekozen plek, zodra die en de andere binnen zijn.
    for (let i = 1; i < lines.length; i++) {
      const [first, other] = [ok[0], ok[i]];
      explanations.push({
        key: other.ref, title: used.length > 2 ? e.pair(other.name, first.name) : null,
        text: explain(contrast(toMonths(lines[0]), toMonths(lines[i])), {
          ...input, a: first.name, b: other.name, mode: 'places', caveats: caveatsFor(first, other), where: { a: first.centre, b: other.centre },
        }, e),
      });
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>{c.title}</h1>
        <p className="muted">{c.lead}</p>
      </div>

      <div className="row controls">
        <div className="field">
          <span>{c.mode}</span>
          <Segmented<'areas' | 'periods'> label={c.mode} value={mode} onChange={(v) => update((p) => (v === 'periods' ? p.set('modus', 'jaren') : p.delete('modus')))}
            options={[{ value: 'areas', label: c.areas }, { value: 'periods', label: c.periods }]} />
        </div>
      </div>

      <section className="section" aria-labelledby="gekozen">
        <h2 id="gekozen">{c.chosen}</h2>
        {items.length > 0 && (
          <ul className="chips">
            {used.map((item, i) => {
              const name = nameOf(item, i);
              return (
                <li key={item.ref}>
                  {mode === 'areas' && <i className="key" style={{ background: `var(--series-${i + 1})` }} />}
                  <Link to={areaPath(item.ref, item.name)}>{name}</Link>
                  <Button variant="ghost" aria-label={`${c.remove}: ${name}`} onClick={() => setItems(items.filter((x) => x.ref !== item.ref))}>×</Button>
                </li>
              );
            })}
          </ul>
        )}
        {items.length >= 3 && mode === 'areas' ? <p className="muted small">{c.max}</p> : (mode === 'areas' || !items.length) && (
          <div className="compare-add">
            <PlaceSearchAdd onAdd={add} />
            {list.length > 0 && (
              <div className="row">
                {list.filter((a) => !items.some((i) => i.ref === a.ref)).map((a) => (
                  <Button key={a.ref} variant="secondary" onClick={() => add({ ref: a.ref, name: a.ref.startsWith('punt') || a.ref.startsWith('vorm') ? a.name : undefined })}>+ {a.name}</Button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Eerst de plekken; meetwaarde en periode pas als er iets te vergelijken is. */}
      {items.length > 0 && (
        <div className="row controls">
          <Select<VariableId> label={t.analysis.variable} value={variable} onChange={(v) => update((p) => p.set('v', v))}
            options={CHOICES.map((id) => ({ value: id, label: t.variables[id].name }))} />
          {mode === 'periods' && (
            <>
              <Select label={c.year} value={yearA} onChange={(v) => update((p) => p.set('jaar', v))} options={years.map((y) => ({ value: y, label: y }))} />
              <Select label={c.otherYear} value={yearB} onChange={(v) => update((p) => p.set('met', v))} options={years.map((y) => ({ value: y, label: y }))} />
              <Select label={c.fromMonth} value={monthFrom} onChange={(v) => setMonths(v, monthTo)} options={MONTHS.map((mm) => ({ value: mm, label: monthName(mm) }))} />
              <Select label={c.toMonth} value={monthTo} onChange={(v) => setMonths(monthFrom, v)} options={MONTHS.map((mm) => ({ value: mm, label: monthName(mm) }))} />
            </>
          )}
          {mode === 'areas' && (
            <PeriodPicker value={span} onChange={setSpan} period={period} first={HISTORY_START} last={last} ranges={['year', '5year', 'all', 'custom']} fallback="all" />
          )}
        </div>
      )}

      {!items.length && <EmptyState title={c.title}>{c.none}</EmptyState>}
      {!!items.length && waiting.length > 0 && (ok.length === 0
        ? <div className="loadingbox" role="status"><span className="muted small">{c.loading(t.variables[variable].name)}</span><Loading lines={6} /></div>
        : <p className="muted small" role="status">{waiting.map((item) => c.loading(nameOf(item, used.indexOf(item)))).join(' ')}</p>)}
      {failed.map((f) => <p key={f.ref} className="notice" role="alert">{c.failed(f.name)}</p>)}

      {ok.length > 0 && (
        <>
          <ChartFrame
            title={label}
            // In de eenheid van de bron (°C, mm …), ook als de site °F of inch toont: die staat in de kop.
            csv={{ name: `vergelijk-${variable}`, rows: [[t.analysis.month, ...lines.map((l) => `${l.label}${info.unit ? ` (${info.unit})` : ''}`)], ...dates.map((d) => [d.slice(0, 7), ...lines.map((l) => {
              const value = l.points.find((p) => p.date === d)?.value;
              return value === undefined ? null : +value.toFixed(info.digits + 2);
            })])] }}
            footer={(
              <>
                <ul className="legend">
                  {lines.map((l) => (
                    <li key={l.id}><svg width="26" height="8" aria-hidden="true"><line x1="0" y1="4" x2="26" y2="4" stroke={`var(--series-${l.slot})`} strokeWidth="2" strokeDasharray={l.slot === 2 ? '9 3' : l.slot === 3 ? '2 3' : undefined} /></svg>{l.label}</li>
                  ))}
                </ul>
                <SourceInfo source={SOURCES[info.source].name} url={SOURCES[info.source].url} kind={SOURCES[info.source].kind} />
              </>
            )}
          >
            <TimeChart title={label} yLabel={variableAxis(t.variables[variable], info.unit, locale)} series={lines} step="month" unit={info.unit} digits={info.digits} height={320} />
          </ChartFrame>

          <DataTable
            stack
            caption={c.tableTitle}
            rows={summary}
            rowKey={(r) => r.label}
            columns={[
              { key: 'name', label: mode === 'periods' ? c.year : c.pickArea, render: (r) => r.label },
              { key: 'value', label: info.aggregate === 'sum' ? `${c.mean} ${c.perMonth.toLowerCase()}` : c.mean, align: 'right', render: (r) => number(r.mean) },
              ...(info.aggregate === 'sum' && mode === 'periods' ? [{ key: 'total', label: c.total, align: 'right' as const, render: (r: (typeof summary)[number]) => number(r.total) }] : []),
              { key: 'min', label: 'Min', align: 'right', render: (r) => number(r.min) },
              { key: 'max', label: 'Max', align: 'right', render: (r) => number(r.max) },
              { key: 'n', label: t.analysis.pairs, align: 'right', render: (r) => r.n },
            ]}
          />
          <p className="muted small">{dates.length > 0 && `${formatDate(dates[0], 'month', locale)} – ${formatDate(dates.at(-1)!, 'month', locale)}`}</p>

          {explanations.length > 0 && (
            <section className="section explain" aria-labelledby="uitleg">
              <h2 id="uitleg">{e.title}</h2>
              {explanations.map((x) => (
                <div key={x.key} className="explain-part">
                  {x.title && <h3>{x.title}</h3>}
                  {typeof x.text === 'string' ? <p className="muted">{x.text}</p> : (
                    <>
                      <p><strong>{x.text.what}</strong> {x.text.meaning}{x.text.place && ` ${x.text.place}`}</p>
                      {(x.text.timing || x.text.together) && <p>{[x.text.timing, x.text.together].filter(Boolean).join(' ')}</p>}
                      {x.text.caveats.map((caveat) => <p key={caveat} className="muted small">{caveat}</p>)}
                    </>
                  )}
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

/** Zoekveld dat een plek aan de vergelijking toevoegt in plaats van te navigeren. */
function PlaceSearchAdd({ onAdd }: { onAdd: (item: Item) => void }) {
  return (
    <PlaceSearch
      onArea={(ref) => onAdd({ ref })}
      onPlace={(p: Place) => onAdd({ ref: pointRef(p.lat, p.lon, p.radius ?? 1000), name: p.name })}
    />
  );
}

