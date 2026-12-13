// Herbruikbare bouwstenen. Statussen en trends hebben altijd tekst en een vorm, nooit alleen kleur.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useLocale, useMessages } from '../app/preferences';
import { downloadCsv, downloadPng, downloadSvg, type Cell } from '../charts/export';
import { formatDate } from '../charts/format';
import { toneStyle, type Tone } from './tones';
import type { SourceKind } from '../data/types';
import { tabbarFolded, useDefaults } from '../data/local';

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

/** Een vlak met een kop; `level` 2 direct onder de paginakop (zo slaat de kopvolgorde niets over). */
export function Card({ title, level = 3, children }: { title?: ReactNode; level?: 2 | 3; children: ReactNode }) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <section className="card">
      {title && <Heading className={level === 2 ? 'card-title' : undefined}>{title}</Heading>}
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

/** `text` vervangt "Stijgt"/"Daalt" door een hele zin ("20 punten lager dan een jaar eerder"). */
export function TrendLabel({ trend, detail, text }: { trend: Trend; detail?: string; text?: string }) {
  const t = useMessages();
  return (
    <span className="trend">
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path d={TREND_SHAPE[trend]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {text ?? t.trend[trend]}
      {detail && <span className="num">{detail}</span>}
    </span>
  );
}

/**
 * Een kerncijfer. Met `onSelect` is de tegel een knop die iets anders laat zien (de grafiek eronder): `selected` zegt
 * of dat nu deze is, `controls` het id van wat hij bestuurt.
 */
export function KpiTile({ label, value, unit, trend, trendDetail, status, tone, children, onSelect, selected = false, controls }: {
  label: string; value: ReactNode; unit?: string; trend?: Trend; trendDetail?: string; status?: Status; tone?: Tone; children?: ReactNode;
  onSelect?: () => void; selected?: boolean; controls?: string;
}) {
  const className = `kpi${tone ? ' kpi-toned' : ''}${onSelect ? ' kpi-button kpi-pick' : ''}`;
  const body = (
    <>
      <span className="kpi-label">{label}</span>
      <span className="kpi-value">{value}{unit && <small>{unit}</small>}</span>
      {trend && <TrendLabel trend={trend} detail={trendDetail} />}
      {status && <StatusBadge status={status} />}
      {children}
    </>
  );
  if (onSelect) {
    return (
      <button type="button" className={className} style={tone ? toneStyle(tone) : undefined} aria-pressed={selected} aria-controls={controls} onClick={onSelect}>
        {body}
      </button>
    );
  }
  return <div className={className} style={tone ? toneStyle(tone) : undefined}>{body}</div>;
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

/**
 * Ligt een score in het laatste derde van zijn zone, dan de buurzone waar hij dicht bij zit: "aandacht, bijna goed".
 * Zones: slecht 0–45, aandacht 45–70, goed 70–100.
 */
export function nearZone(score: number): Status | null {
  if (score >= 70) return score < 80 ? 'attention' : null;
  if (score >= 45) return score >= 70 - 25 / 3 ? 'good' : score < 45 + 25 / 3 ? 'poor' : null;
  return score >= 30 ? 'attention' : null;
}

/**
 * Peilschaal van 0 tot 100: maatstreepjes zoals op een waterpeilschaal, met een wijzer op de score. `plain`: zonder
 * getallen (bij de echte waarde): alleen de zones en waar de toestand daarin ligt.
 */
export function StaffGauge({ score, plain = false }: { score: number | null; plain?: boolean }) {
  const t = useMessages();
  const x = (v: number) => 4 + v * 2.92;
  const near = score === null ? null : nearZone(score);
  const label = score === null ? t.status.unknown
    : plain ? `${t.status[statusOfScore(score)]}${near ? `, ${t.data.almost(t.status[near].toLowerCase())}` : ''}`
      : t.data.scoreLabel(Math.round(score));
  return (
    <div className="gauge">
      <svg viewBox={plain ? '0 0 300 31' : '0 0 300 38'} role="img" aria-label={label}>
        <rect className="zone-poor" x={x(0)} y="16" width={x(45) - x(0) - 1} height="5" />
        <rect className="zone-attention" x={x(45)} y="16" width={x(70) - x(45) - 1} height="5" />
        <rect className="zone-good" x={x(70)} y="16" width={x(100) - x(70)} height="5" />
        {Array.from({ length: 21 }, (_, i) => i * 5).map((v) => (
          <line key={v} className="tick" x1={x(v)} x2={x(v)} y1="22" y2={v % 25 === 0 ? 30 : 26} />
        ))}
        {!plain && [0, 25, 50, 75, 100].map((v) => (
          <text key={v} x={x(v)} y="38" textAnchor={v === 0 ? 'start' : v === 100 ? 'end' : 'middle'}>{v}</text>
        ))}
        {score !== null && <path className="marker" d={`M${x(score)} 15l-6 -11h12z`} />}
      </svg>
    </div>
  );
}

/**
 * Herkomst en versheid van een dataset: wat voor gegevens het zijn (waarnemingen, metingen, model) en van wie
 * ("Bron: metingen – BRO"), en tot welke dag ze lopen.
 */
export function SourceInfo({ source, url, updated, kind }: { source?: string; url?: string; updated?: string; kind?: SourceKind }) {
  const t = useMessages();
  const locale = useLocale();
  const who = source && (url ? <a href={url} target="_blank" rel="noreferrer">{source}</a> : source);
  return (
    <dl className="source">
      <div><dt>{t.data.source}:</dt><dd>{kind && t.data.kinds[kind]}{kind && who && ' – '}{who}</dd></div>
      {updated && <div><dt>{t.data.updated}:</dt><dd><time dateTime={updated}>{formatDate(updated.slice(0, 10), 'day', locale)}</time></dd></div>}
    </dl>
  );
}

/** Een ⓘ met een korte uitleg: bij aanwijzen, bij focus en (op een telefoon) bij tikken. Escape sluit. */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className={open ? 'infotip open' : 'infotip'}>
      <button type="button" className="infotip-button" aria-label={label} aria-describedby={id} aria-expanded={open}
        onClick={() => setOpen(!open)} onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
          <path d="M8 7v4.2M8 4.6v.1" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>
      <span role="tooltip" id={id} className="infotip-text">{text}</span>
    </span>
  );
}

export type Column<Row> = {
  key: string; label: string; align?: 'right'; render: (row: Row) => ReactNode;
  /** Sorteerbaar op deze waarde: de kop wordt een knop met een pijltje. */
  sort?: (row: Row) => number | string;
  /** Korte uitleg bij de kop (ⓘ). */
  info?: string;
};
type Sort = { key: string; dir: 'asc' | 'desc' };

export function DataTable<Row>({ caption, columns, rows, rowKey, stack, sort: initial }: {
  caption: string; columns: Column<Row>[]; rows: Row[]; rowKey: (row: Row, i: number) => string;
  /** Op een smal scherm elke rij onder elkaar, voor tabellen met veel tekst. */
  stack?: boolean;
  /** Hoe de tabel eerst gesorteerd is (de rijen komen dan al in die volgorde binnen). */
  sort?: Sort;
}) {
  const t = useMessages();
  const [sort, setSort] = useState<Sort | undefined>(initial);
  const by = columns.find((c) => c.key === sort?.key)?.sort;
  const shown = !by || !sort ? rows : [...rows].sort((a, b) => {
    const [x, y] = [by(a), by(b)];
    const order = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    return sort.dir === 'asc' ? order : -order;
  });
  const toggle = (key: string) => setSort((s) => ({ key, dir: s?.key === key && s.dir === 'desc' ? 'asc' : 'desc' }));
  const head = (c: Column<Row>) => {
    const dir = sort?.key === c.key ? sort.dir : undefined;
    return (
      <th key={c.key} scope="col" className={c.align ? 'align-right' : undefined}
        aria-sort={c.sort ? (dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none') : undefined}>
        {c.sort ? (
          <button type="button" className="th-sort" onClick={() => toggle(c.key)}
            title={dir === 'desc' ? t.data.sortAscending : t.data.sortDescending}>
            {c.label}
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" className={dir ? `sort-${dir}` : 'sort-none'}>
              <path d={dir === 'asc' ? 'M5 1.5v7M2 4.5l3-3 3 3' : 'M5 8.5v-7M2 5.5l3 3 3-3'} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : c.label}
        {c.info && <InfoTip text={c.info} label={t.data.explainColumn(c.label)} />}
      </th>
    );
  };
  return (
    // Toetsenbordgebruikers moeten een brede tabel kunnen schuiven.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="table-scroll" tabIndex={0} role="region" aria-label={t.data.tableOf(caption)}>
      <table className={`table${stack ? ' table-stack' : ''}`}>
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>{columns.map(head)}</tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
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
  const t = useMessages();
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  const selected = tabs.findIndex((tab) => tab.id === value);
  const current = tabs[Math.max(0, selected)];
  // Ingeklapt (knopje rechts in de balk): alleen het gekozen tabblad, zodat de balk de inhoud niet bedekt. Onthouden.
  const folded = tabbarFolded.use();
  // Op een smal scherm schuift de rij mee, zodat het gekozen tabblad zichtbaar is (zonder de pagina te verschuiven).
  useEffect(() => {
    const row = list.current;
    const tab = refs.current[selected];
    if (row && tab && !folded) row.scrollLeft = tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.clientWidth) / 2;
  }, [selected, folded]);
  // Staan er tabbladen buiten beeld, dan vervaagt die kant en staat er een pijltje (alleen een hint: de pijltjestoetsen
  // werken in de rij zelf).
  const [more, setMore] = useState({ left: false, right: false });
  useEffect(() => {
    const row = list.current;
    if (!row) return;
    const update = () => setMore((m) => {
      const next = { left: row.scrollLeft > 2, right: row.scrollLeft + row.clientWidth < row.scrollWidth - 2 };
      return next.left === m.left && next.right === m.right ? m : next;
    });
    update();
    row.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(row);
    return () => { row.removeEventListener('scroll', update); observer?.disconnect(); };
  }, []);
  const nudge = (dir: 1 | -1) => list.current?.scrollBy({ left: dir * list.current.clientWidth * 0.6, behavior: 'smooth' });
  const onKey = (e: KeyboardEvent, i: number) => {
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const j = (next + tabs.length) % tabs.length;
    refs.current[j]?.focus();
    onChange(tabs[j].id);
  };
  const arrow = (dir: 1 | -1) => (
    <button type="button" className={`tabs-more tabs-more-${dir === 1 ? 'right' : 'left'}`} tabIndex={-1} aria-hidden="true" onClick={() => nudge(dir)}>
      <svg width="14" height="14" viewBox="0 0 14 14"><path d={dir === 1 ? 'M5 2.5 9.5 7 5 11.5' : 'M9 2.5 4.5 7 9 11.5'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
  return (
    <div>
      <div className="tabbar" data-folded={folded || undefined} data-more-left={(!folded && more.left) || undefined} data-more-right={(!folded && more.right) || undefined}>
      {!folded && more.left && arrow(-1)}
      <div className="tablist" role="tablist" aria-label={label} ref={list} id={`${base}-list`} hidden={folded}>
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
      {!folded && more.right && arrow(1)}
      {/* Eén knop (de focus blijft erop): ingeklapt toont hij het gekozen tabblad met een pijltje omlaag. */}
      <button type="button" className="tabbar-toggle" aria-expanded={!folded} aria-controls={`${base}-list`}
        aria-label={folded ? t.app.tabsUnfold(current.label) : t.app.tabsFold} title={folded ? undefined : t.app.tabsFold}
        onClick={() => tabbarFolded.set(!folded)}>
        {folded && current.tone && <span className="tab-dot" style={toneStyle(current.tone)} aria-hidden="true" />}
        {folded && <span aria-hidden="true">{current.label}</span>}
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path d={folded ? 'M2.5 5 7 9.5 11.5 5' : 'M2.5 9 7 4.5 11.5 9'} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      </div>
      <div className="tabpanel" role="tabpanel" id={`${base}-panel`} aria-labelledby={`${base}-${value}`}>
        {children}
      </div>
    </div>
  );
}

type Option<V extends string> = { value: V; label: string };

/**
 * Filter met aanklikbare chips: meerdere tegelijk aan, en "Alle" (niets gekozen) zet alles terug. Elke chip is een
 * schakelknop (`aria-pressed`).
 */
export function FilterChips<V extends string>({ label, all, options, value, onChange }: {
  label: string; all: string; options: Option<V>[]; value: V[]; onChange: (next: V[]) => void;
}) {
  const toggle = (v: V) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <div className="filter-chips" role="group" aria-label={label}>
      <button type="button" className="filter-chip" aria-pressed={value.length === 0} onClick={() => onChange([])}>{all}</button>
      {options.map((o) => (
        <button key={o.value} type="button" className="filter-chip" aria-pressed={value.includes(o.value)} onClick={() => toggle(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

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

/**
 * Kader rond een grafiek: dezelfde cijfers als tabel, en export als CSV, SVG of PNG. Tabel en export staan samen onder
 * "Meer", zodat de bediening ook op een telefoon op één regel past. `subtitle`: wat de grafiek toont (de periode).
 */
export function ChartFrame({ title, subtitle, controls, table, footer, csv, tone, children }: {
  title: string; subtitle?: ReactNode; controls?: ReactNode; table?: ReactNode; footer?: ReactNode; csv?: { name: string; rows: Cell[][] }; tone?: Tone;
  children: ReactNode;
}) {
  const t = useMessages();
  const locale = useLocale();
  const [asTable, setAsTable] = useState(false);
  const frame = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const svg = () => frame.current?.querySelector<SVGSVGElement>('.chart > svg');
  // Na een keuze gaat het menu dicht.
  const then = (action: () => void) => () => { action(); if (menu.current) menu.current.open = false; };
  return (
    <figure className={tone ? 'chartframe chartframe-toned' : 'chartframe'} ref={frame} style={tone ? toneStyle(tone) : undefined}>
      <div className="chartframe-head">
        <figcaption>
          <h3>{title}</h3>
          {subtitle && <p className="muted small num chartframe-sub">{subtitle}</p>}
        </figcaption>
        <div className="row no-print chartframe-actions">
          {controls}
          {(table || csv) && (
            <details className="export" ref={menu}>
              <summary className="button button-ghost">
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
                {t.data.more}
              </summary>
              <div>
                {table && (
                  <Button variant="ghost" aria-pressed={asTable} onClick={then(() => setAsTable(!asTable))}>
                    {asTable ? t.data.showChart : t.data.showTable}
                  </Button>
                )}
                {csv && (
                  <>
                    <Button variant="ghost" onClick={then(() => downloadCsv(csv.name, csv.rows, locale))}>{t.data.export}: CSV ({t.data.exportData})</Button>
                    <Button variant="ghost" disabled={asTable} onClick={then(() => { const s = svg(); if (s) downloadSvg(csv.name, s); })}>{t.data.export}: SVG</Button>
                    <Button variant="ghost" disabled={asTable} onClick={then(() => { const s = svg(); if (s) void downloadPng(csv.name, s); })}>{t.data.export}: PNG</Button>
                  </>
                )}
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

/** `level` 2 als er geen h2 boven staat (direct onder de paginakop). */
export function EmptyState({ title, children, action, level = 3 }: { title: string; children?: ReactNode; action?: ReactNode; level?: 2 | 3 }) {
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="state">
      <Heading>{title}</Heading>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry, level = 3 }: { message: string; onRetry?: () => void; level?: 2 | 3 }) {
  const t = useMessages();
  const Heading = level === 2 ? 'h2' : 'h3';
  return (
    <div className="state state-error" role="alert">
      <Heading>{t.data.errorTitle}</Heading>
      <p>{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>{t.data.retry}</Button>}
    </div>
  );
}

/**
 * Instellingen → Meer details (standaard uit): technische regels zoals waar gemeten is (modelcel, afstand), r-waarden
 * en de uitleg van vensters. Meldingen die ertoe doen (niet actueel, bron uitgevallen, geen gegevens) staan er altijd.
 */
export const useDetails = () => useDefaults().details;
export function Detail({ children }: { children: ReactNode }) {
  return useDetails() ? <>{children}</> : null;
}
