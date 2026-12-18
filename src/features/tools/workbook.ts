// De bladen van de Excel-export: alle reeksen van een plek naast elkaar per dag, week, maand of jaar, en per reeks de bron.
import { aggregate, usableStep, within, type Period, type Step } from '../../../shared/aggregate';
import type { XlsxCell, XlsxSheet } from '../../charts/xlsx';
import type { Series, VariableId } from '../../data/types';
import { SOURCES, VARIABLES } from '../../data/variables';

export type WorkbookTexts = {
  data: string; about: string; place: string;
  date: string; variable: string; unit: string; source: string; link: string; step: string; from: string; to: string; values: string;
  steps: Record<Step, string>;
  name: string; ref: string; period: string; made: string; note: string;
};

/** Een maand- of jaarreeks wordt niet fijner dan hij is. */
const stepOf = (id: VariableId, wanted: Step, period: Period): Step =>
  VARIABLES[id].frequency === 'year' ? 'year' : usableStep(wanted, period, VARIABLES[id].frequency === 'month' ? 'month' : 'day');

const round = (value: number, digits: number) => +value.toFixed(digits + 1);

/** Welke reeksen in de periode waarden hebben, in de volgorde van VARIABLES. */
export function exportable(series: Partial<Record<VariableId, Series>>, period: Period): VariableId[] {
  return (Object.keys(VARIABLES) as VariableId[]).filter((id) => within(series[id]?.points ?? [], period).length > 0);
}

export function workbook(series: Partial<Record<VariableId, Series>>, { step, period, texts, names, unitText, place, today }: {
  step: Step; period: Period; texts: WorkbookTexts;
  names: (id: VariableId) => string; unitText: (unit: string) => string;
  place: { name: string; ref: string }; today: string;
}): XlsxSheet[] {
  const ids = exportable(series, period);
  const columns = ids.map((id) => {
    const s = series[id]!;
    const used = stepOf(id, step, period);
    const buckets = aggregate(within(s.points, period), used, VARIABLES[id].aggregate);
    return { id, used, values: new Map(buckets.map((b) => [b.date, round(b.value, VARIABLES[id].digits)])) };
  });
  const dates = [...new Set(columns.flatMap((c) => [...c.values.keys()]))].sort();
  const header: XlsxCell[] = [texts.date, ...ids.map((id) => (series[id]!.unit ? `${names(id)} (${unitText(series[id]!.unit)})` : names(id)))];
  const data: XlsxSheet = {
    name: texts.data, header: true, widths: [12, ...ids.map(() => 18)],
    rows: [header, ...dates.map((date) => [{ date }, ...columns.map((c) => c.values.get(date) ?? null)])],
  };
  const about: XlsxSheet = {
    name: texts.about, header: true, widths: [32, 12, 34, 40, 10, 12, 12, 10],
    rows: [
      [texts.variable, texts.unit, texts.source, texts.link, texts.step, texts.from, texts.to, texts.values],
      ...columns.map((c) => {
        const s = series[c.id]!;
        const source = SOURCES[s.source];
        const points = [...c.values.keys()];
        return [names(c.id), unitText(s.unit), source?.name ?? s.source, source?.url ?? '', texts.steps[c.used],
          points[0] ? { date: points[0] } : null, points.at(-1) ? { date: points.at(-1)! } : null, points.length];
      }),
    ],
  };
  const info: XlsxSheet = {
    name: texts.place, widths: [16, 60],
    rows: [
      [texts.name, place.name], [texts.ref, place.ref], [texts.period, `${period.from} – ${period.to}`],
      [texts.step, texts.steps[step]], [texts.made, { date: today }], [], [texts.note],
    ],
  };
  return [data, about, info];
}
