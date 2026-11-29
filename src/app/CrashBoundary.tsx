import { Component, type ReactNode } from 'react';
import { Button } from '../ui/components';
import { useMessages } from './preferences';

function Crash() {
  const t = useMessages();
  return (
    <div className="state state-error" role="alert">
      <h2>{t.crash.title}</h2>
      <p>{t.crash.text}</p>
      <Button variant="secondary" onClick={() => window.location.reload()}>{t.crash.reload}</Button>
    </div>
  );
}

export default class CrashBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Crash /> : this.props.children;
  }
}
