// Vorstdagen en de langste droge periode in de gekozen periode, met wat gewoonlijk is (shared/climate.ts). Niet in de score.
import { FROST_BELOW, frostDays, longestDryRun, usual } from '../../../shared/climate';
import type { Period } from '../../../shared/aggregate';
import { formatNumber, spanText } from '../../charts/format';
import { useLocale, useMessages } from '../../app/preferences';
import type { Series } from '../../data/types';
import { KpiTile } from '../../ui/components';

const frostCount = (points: Series['points'], from: string, to: string) => frostDays(points, from, to)?.days ?? null;
const dryCount = (points: Series['points'], from: string, to: string) => longestDryRun(points, from, to)?.days ?? null;

export function FrostTile({ series, period }: { series: Series; period: Period }) {
  const t = useMessages();
  const locale = useLocale();
  const frost = frostDays(series.points, period.from, period.to);
  const normal = usual(series.points, period.from, period.to, frostCount);
  const ahead = (series.outlook ?? []).filter((p) => p.value < FROST_BELOW).length;
  return (
    <KpiTile label={t.dash.frostDays} value={frost ? frost.days : '–'} unit={frost ? t.dash.ofDays(frost.of) : undefined} tone="warm">
      {normal !== null && <span className="muted small">{t.dash.usually(formatNumber(normal, 0, locale))}</span>}
      {ahead > 0 && <span className="small">{t.dash.frostAhead(ahead)}</span>}
    </KpiTile>
  );
}

export function DryTile({ series, period }: { series: Series; period: Period }) {
  const t = useMessages();
  const locale = useLocale();
  const dry = longestDryRun(series.points, period.from, period.to);
  const normal = usual(series.points, period.from, period.to, dryCount);
  return (
    <KpiTile label={t.dash.dryRun} value={dry ? dry.days : '–'} unit={dry ? t.dash.days(dry.days) : undefined} tone="dry">
      {dry?.from && dry.to && dry.days > 1 && (
        <span className="muted small">{spanText(dry.from, dry.to, 'day', locale)}</span>
      )}
      {normal !== null && <span className="muted small">{t.dash.usually(formatNumber(normal, 0, locale))}</span>}
    </KpiTile>
  );
}
