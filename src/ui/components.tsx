// Herbruikbare bouwstenen. Statussen en trends hebben altijd tekst en een vorm, nooit alleen kleur.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLocale, useMessages } from '../app/preferences';
import { downloadCsv, downloadPng, downloadSvg, type Cell } from '../charts/export';
import { formatDate } from '../charts/format';
import { toneStyle, type Tone } from './tones';

export type Status = 'good' | 'attention' | 'poor' | 'unknown';
export type Trend = 'up' | 'down' | 'flat';

type ButtonProps = {
  variant?: 'primary' | 'secondary' | 'ghost';
  children: ReactNode;
} & (
  | ({ to: string } & Omit<React.ComponentProps<typeof Link>, 'to'>)
  | ({ to?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>)
);

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const cls = `button button-${variant} ${className}`.trim();
  if (props.to !== undefined) return <Link {...props} className={cls} />;
  return <button type="button" {...props} className={cls} />;
}

export function Card({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      {title && <h3>{title}</h3>}
      {children}
    </section>
  );
}

export const STATUS_SHAPE: Record<Status, string> = {
  good: 'M2 6.5l2.8 2.8L10 3.7',
  attention: 'M6 1.8v5.4M6 9.6v.6',
  poor: 'M2.5 2.5l7 7M9.5 2.5l-7 7',
  unknown: 'M2.5 6h7',
};

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const t = useMessages();
  return (
    <span className={`badge badge-${status}`}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d={STATUS_SHAPE[status]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      </svg>
      {label ?? t.status[status]}
    </span>
  );
}

const TREND_SHAPE: Record<Trend, string> = { up: 'M2 9l8-6M5 3h5v5', down: 'M2 3l8 6M5 9h5V4', flat: 'M2 6h8M7 3l3 3-3 3' };

export function TrendLabel({ trend, detail }: { trend: Trend; detail?: string }) {
  const t = useMessages();
  return (
    <span className="trend">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d={TREND_SHAPE[trend]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {t.trend[trend]}
      {detail && <span className="num">{detail}</span>}
    </span>
  );
}

export function KpiTile({ label, value, unit, trend, trendDetail, status, tone, children }: {
  label: string; value: ReactNode; unit?: string; trend?: Trend; trendDetail?: string; status?: Status; tone?: Tone; children?: ReactNode;
}) {
  return (
    <div className={tone ? 'kpi kpi-toned' : 'kpi'} style={tone ? toneStyle(tone) : undefined}>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}{unit && <small>{unit}</small>}</span>
      {trend && <TrendLabel trend={trend} detail={trendDetail} />}
      {status && <StatusBadge status={status} />}
      {children}
    </div>
  );
}

/**
 * Laadcirkel zoals op iOS: acht streepjes die rondgaan. Met `label` is het een statusmelding voor
 * schermlezers; zonder label is hij alleen decoratie (de tekst ernaast zegt het dan).
 */
export function Spinner({ label, size = 'm' }: { label?: string; size?: 's' | 'm' | 'l' }) {
  const bars = Array.from({ length: 8 }, (_, i) => (
    <rect key={i} x="11" y="2.5" width="2" height="5.5" rx="1" transform={`rotate(${i * 45} 12 12)`} opacity={1 - i * 0.11} />
  ));
  return (
    <span className={`spinner spinner-${size}`} role={label ? 'status' : undefined} aria-hidden={label ? undefined : true}>
      <svg viewBox="0 0 24 24">{bars}</svg>
      {label && <span className="visually-hidden">{label}</span>}
    </span>
  );
}

export const statusOfScore = (score: number | null): Status =>
  score === null ? 'unknown' : score >= 70 ? 'good' : score >= 45 ? 'attention' : 'poor';

/** Peilschaal van 0 tot 100: maatstreepjes zoals op een waterpeilschaal, met een wijzer op de score. */
export function StaffGauge({ score }: { score: number | null }) {
  const t = useMessages();
  const x = (v: number) => 4 + v * 2.92;
  const label = score === null ? t.status.unknown : t.data.scoreLabel(Math.round(score));
  return (
    <div className="gauge">
      <svg viewBox="0 0 300 38" role="img" aria-label={label}>
        <rect className="zone-poor" x={x(0)} y="16" width={x(45) - x(0) - 1} height="5" />
        <rect className="zone-attention" x={x(45)} y="16" width={x(70) - x(45) - 1} height="5" />
        <rect className="zone-good" x={x(70)} y="16" width={x(100) - x(70)} height="5" />
        {Array.from({ length: 21 }, (_, i) => i * 5).map((v) => (
          <line key={v} className="tick" x1={x(v)} x2={x(v)} y1="22" y2={v % 25 === 0 ? 30 : 26} />
        ))}
        {[0, 25, 50, 75, 100].map((v) => (
          <text key={v} x={x(v)} y="38" textAnchor={v === 0 ? 'start' : v === 100 ? 'end' : 'middle'}>{v}</text>
        ))}
        {score !== null && <path className="marker" d={`M${x(score)} 15l-6 -11h12z`} />}
      </svg>
    </div>
  );
}

/** Herkomst, versheid en betrouwbaarheid van een dataset. */
export function SourceInfo({ source, url, updated, tier }: { source: string; url?: string; updated?: string; tier: 1 | 2 | 3 }) {
  const t = useMessages();
  const locale = useLocale();
  return (
    <dl className="source">
      <div><dt>{t.data.source}:</dt><dd>{url ? <a href={url} target="_blank" rel="noreferrer">{source}</a> : source}</dd></div>
      {updated && <div><dt>{t.data.updated}:</dt><dd><time dateTime={updated}>{formatDate(updated.slice(0, 10), 'day', locale)}</time></dd></div>}
      <div><dt>{t.data.reliability}:</dt><dd>{t.data[`tier${tier}`]}</dd></div>
    </dl>
  );
}

export type Column<Row> = { key: string; label: string; align?: 'right'; render: (row: Row) => ReactNode };

export function DataTable<Row>({ caption, columns, rows, rowKey, stack }: {
  caption: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row, i: number) => string;
  /** Op een smal scherm elke rij onder elkaar, voor tabellen met veel tekst. */
  stack?: boolean;
}) {
  return (
    // Toetsenbordgebruikers moeten een brede tabel kunnen schuiven.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="table-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className={`table${stack ? ' table-stack' : ''}`}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>{columns.map((c) => <th key={c.key} scope="col" className={c.align ? 'align-right' : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={rowKey(row, i)}>
              {columns.map((c) => <td key={c.key} data-label={c.label} className={c.align ? 'align-right' : undefined}>{c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tabbladen volgens het ARIA-patroon: pijltjes, Home en End wisselen. */
export function Tabs<Id extends string>({ label, tabs, value, onChange, children }: {
  /** `group`: dit tabblad begint een nieuwe groep (met een streepje ervoor). */
  label: string; tabs: { id: Id; label: string; tone?: Tone; group?: boolean }[]; value: Id; onChange: (id: Id) => void; children: ReactNode;
}) {
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const selected = tabs.findIndex((tab) => tab.id === value);
  // Op een smal scherm schuift de rij mee, zodat het gekozen tabblad zichtbaar is (zonder de pagina te verschuiven).
  useEffect(() => {
    const row = list.current;
    const tab = refs.current[selected];
    if (row && tab) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.clientWidth) / 2;
  }, [selected]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const j = (next + tabs.length) % tabs.length;
    refs.current[j]?.focus();
    onChange(tabs[j].id);
  };
  return (
    <div>
      <div className="tablist" role="tablist" aria-label={label} ref={list}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => { refs.current[i] = el; }}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            className={tab.group ? 'tab tab-group' : 'tab'}
            aria-selected={tab.id === value}
            aria-controls={`${base}-panel`}
            tabIndex={tab.id === value ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {tab.tone && <span className="tab-dot" style={toneStyle(tab.tone)} aria-hidden="true" />}
            {tab.label}
          </button>
        ))}
      </div>
      <div className="tabpanel" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`}>
        {children}
      </div>
    </div>
  );
}

type Option<V extends string> = { value: V; label: string };

/** Keuzelijst; met `groups` in benoemde groepen (lege groepen vallen weg). */
export function Select<V extends string>({ label, value, options = [], groups, onChange }: {
  label: string; value: V; options?: Option<V>[]; groups?: { label: string; options: Option<V>[] }[]; onChange: (v: V) => void;
}) {
  const item = (o: Option<V>) => <option key={o.value} value={o.value}>{o.label}</option>;
  return (
    <label className="field">
      <span>{label}</span>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value as V)}>
        {options.map(item)}
        {groups?.filter((g) => g.options.length).map((g) => <optgroup key={g.label} label={g.label}>{g.options.map(item)}</optgroup>)}
      </select>
    </label>
  );
}

type Box = { x: number; y: number; w: number; h: number };
const sameBox = (a: Box | null, b: Box) => !!a && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/** Segmentknop zoals op iOS: de witte duim schuift naar de nieuwe keuze. Zonder meting (verborgen, tests)
 *  krijgt het gekozen label zelf het vlak. */
export function Segmented<V extends string>({ label, value, options, onChange }: {
  label: string; value: V; options: { value: V; label: string; title?: string }[]; onChange: (v: V) => void;
}) {
  const name = useId();
  const box = useRef<HTMLFieldSetElement>(null);
  const [thumb, setThumb] = useState<Box | null>(null);
  const [moving, setMoving] = useState(false);
  const labels = options.map((o) => o.label).join('|');

  useLayoutEffect(() => {
    const field = box.current;
    if (!field) return;
    const measure = () => {
      const chosen = field.querySelector<HTMLInputElement>('input:checked')?.parentElement;
      if (!chosen?.offsetWidth) { setThumb(null); return; }
      const next = { x: chosen.offsetLeft, y: chosen.offsetTop, w: chosen.offsetWidth, h: chosen.offsetHeight };
      setThumb((previous) => (sameBox(previous, next) ? previous : next));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(field);
    return () => observer.disconnect();
  }, [value, labels]);

  // Pas na de eerste plaatsing laten schuiven, anders vliegt de duim bij het laden van links binnen.
  useEffect(() => {
    if (!thumb || moving) return;
    const frame = requestAnimationFrame(() => setMoving(true));
    return () => cancelAnimationFrame(frame);
  }, [thumb, moving]);

  return (
    <fieldset className="segmented" ref={box} data-thumb={thumb ? '' : undefined} data-moving={moving && thumb ? '' : undefined}>
      <legend>{label}</legend>
      {thumb && (
        <div className="segmented-thumb" aria-hidden="true"
          style={{ width: thumb.w, height: thumb.h, transform: `translate(${thumb.x}px, ${thumb.y}px)` }} />
      )}
      {options.map((o) => (
        <label key={o.value} title={o.title}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
          <span data-text={o.label}>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Kader rond een grafiek: dezelfde cijfers als tabel, en export als CSV, SVG of PNG. */
export function ChartFrame({ title, controls, table, footer, csv, tone, children }: {
  title: string; controls?: ReactNode; table?: ReactNode; footer?: ReactNode; csv?: { name: string; rows: Cell[][] }; tone?: Tone; children: ReactNode;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [asTable, setAsTable] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const svg = () => frame.current?.querySelector<SVGSVGElement>('.chart > svg');
  return (
    <figure className={tone ? 'chartframe chartframe-toned' : 'chartframe'} ref={frame} style={tone ? toneStyle(tone) : undefined}>
      <div className="chartframe-head">
        <figcaption><h3>{title}</h3></figcaption>
        <div className="row no-print">
          {controls}
          {table && (
            <Button variant="ghost" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>
              {asTable ? t.data.showChart : t.data.showTable}
            </Button>
          )}
          {csv && (
            <details className="export">
              <summary className="button button-ghost">{t.data.export}</summary>
              <div>
                <Button variant="ghost" onClick={() => downloadCsv(csv.name, csv.rows, locale)}>CSV ({t.data.exportData})</Button>
                <Button variant="ghost" disabled={asTable} onClick={() => { const s = svg(); if (s) downloadSvg(csv.name, s); }}>SVG</Button>
                <Button variant="ghost" disabled={asTable} onClick={() => { const s = svg(); if (s) void downloadPng(csv.name, s); }}>PNG</Button>
              </div>
            </details>
          )}
        </div>
      </div>
      {asTable && table ? table : children}
      {footer}
    </figure>
  );
}

export function Skeleton({ height = '1rem', width = '100%' }: { height?: string; width?: string }) {
  return <span className="skeleton" style={{ height, width }} />;
}

export function Loading({ lines = 3 }: { lines?: number }) {
  const t = useMessages();
  return (
    <div className="grid" role="status">
      <span className="visually-hidden">{t.data.loading}</span>
      {Array.from({ length: lines }, (_, i) => <Skeleton key={i} height="1.2rem" width={`${100 - i * 12}%`} />)}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="state">
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useMessages();
  return (
    <div className="state state-error" role="alert">
      <h3>{t.data.errorTitle}</h3>
      <p>{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>{t.data.retry}</Button>}
    </div>
  );
}
