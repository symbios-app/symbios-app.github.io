import { Component, Suspense, lazy, type ComponentProps, type ReactNode } from 'react';
import { useMessages } from '../../app/preferences';
import { ErrorState, Skeleton } from '../../ui/components';

const AreasMap = lazy(() => import('./AreasMap'));

function Failed() {
  return <ErrorState message={useMessages().crash.text} />;
}

/** Een kaart die niet laadt mag de rest van de pagina niet meenemen. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Failed /> : this.props.children;
  }
}

export default function LazyMap(props: ComponentProps<typeof AreasMap>) {
  return (
    <Boundary>
      <Suspense fallback={<div className="map"><Skeleton height="100%" /></div>}>
        <AreasMap {...props} />
      </Suspense>
    </Boundary>
  );
}
