import { Component, Suspense, type ReactNode } from 'react';
import { useMessages } from '../../app/preferences';
import { ErrorState, Skeleton } from '../../ui/components';

function Failed() {
  return <ErrorState message={useMessages().crash.text} />;
}

/** Kaarten worden pas geladen als ze nodig zijn; een kaart die faalt neemt de pagina niet mee. */
export default class Lazy extends Component<{ children: ReactNode; className?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return <Failed />;
    return <Suspense fallback={<div className={this.props.className ?? 'map'}><Skeleton height="100%" /></div>}>{this.props.children}</Suspense>;
  }
}
