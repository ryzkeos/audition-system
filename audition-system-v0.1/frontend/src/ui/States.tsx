import type { ReactNode } from 'react';

export function SkeletonBlock({ rows = 3, height = '3rem' }: { rows?: number; height?: string }) {
  return (
    <div className="skeleton-stack" aria-busy="true" aria-label="loading">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="state-box">
      <strong>{title}</strong>
      {hint ? <span className="muted">{hint}</span> : null}
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state-box" role="alert">
      <strong>something went wrong</strong>
      <span className="muted">{message}</span>
      <button type="button" className="btn" onClick={onRetry}>
        retry
      </button>
    </div>
  );
}
