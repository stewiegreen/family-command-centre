import { Component, type ReactNode } from 'react';
import { Button } from './Button';

export function Loading({ label = 'Loading…', full = false }: { label?: string; full?: boolean }) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center gap-3 text-sm text-muted ${full ? 'min-h-dvh bg-page' : 'py-24'}`}
    >
      <span className="w-6 h-6 rounded-full border-2 border-border-strong border-t-accent animate-spin" aria-hidden />
      {label}
    </div>
  );
}

/** Keeps a crashed page (or a stale chunk after a deploy) from blanking the app. */
export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-24 px-4 text-center">
        <h2 className="text-lg text-fg">This page didn’t load</h2>
        <p className="text-sm text-muted max-w-xs">Reload to try again.</p>
        <Button onClick={() => window.location.reload()}>Reload</Button>
      </div>
    );
  }
}
