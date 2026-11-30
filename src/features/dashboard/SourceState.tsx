import type { ReactNode } from 'react';
import { useMessages } from '../../app/preferences';
import type { SourceId } from '../../data/types';
import { SOURCES } from '../../data/variables';
import { ErrorState, Skeleton } from '../../ui/components';
import type { Loaded } from './useSources';

/** Toont laden of een storing van één bron; anders de inhoud. */
export default function SourceState<T>({ source, state, height = '12rem', children }: {
  source: SourceId; state: Loaded<T>; height?: string; children: (data: T) => ReactNode;
}) {
  const t = useMessages();
  const name = SOURCES[source].name;
  if (state.data !== undefined) return <>{children(state.data)}</>;
  if (state.error) return <ErrorState message={t.data.sourceError(name, state.error.status)} onRetry={state.retry} />;
  return (
    <div className="loadingbox" role="status">
      <span className="muted small">{t.data.loadingFrom(name)}</span>
      <Skeleton height={height} />
    </div>
  );
}
