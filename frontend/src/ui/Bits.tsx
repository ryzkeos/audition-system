import type { ReactNode } from 'react';
import type { Status } from '../api/types';
import { STATUS_LABEL } from '../lib/format';
import { Icon } from './Icon';

const STATUS_MARK: Record<Status, string> = {
  pending: '...',
  approved: 'ok',
  rejected: 'x',
  withdrawn: '-',
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="badge" data-status={status}>
      <span aria-hidden="true">{STATUS_MARK[status]}</span> {STATUS_LABEL[status]}
    </span>
  );
}

export function FlagMark({ flagged }: { flagged: boolean }) {
  if (!flagged) return null;
  return (
    <span className="flag-mark" title="Flagged">
      <Icon name="flag" size={14} />
      <span className="sr-only">Flagged</span>
    </span>
  );
}

export function TableWrap({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div
      className="table-wrap"
      role="region"
      aria-label={label}
      tabIndex={0}
      onMouseOver={(e) => {
        const cell = (e.target as HTMLElement).closest('td');
        if (!cell || cell.title) return;
        if (cell.scrollWidth > cell.clientWidth) cell.title = cell.textContent ?? '';
      }}
    >
      {children}
    </div>
  );
}

export function Avatar({ name, url }: { name: string; url: string | null }) {
  const is_image = url !== null && /\.(jpg|png|webp)$/.test(url);
  if (is_image) return <img className="avatar" src={url} alt="" loading="lazy" />;
  return (
    <span className="avatar avatar-fallback" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

export function QuotaBar({ approved, quota }: { approved: number; quota: number }) {
  const pct = quota === 0 ? 100 : Math.min(100, Math.round((approved / quota) * 100));
  return (
    <div className="quota">
      <div
        className="quota-track"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={quota}
        aria-valuenow={Math.min(approved, quota)}
        aria-label={`${approved} of ${quota} Slots Approved`}
      >
        <div className="quota-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="muted">
        {approved}/{quota}
        {approved >= quota ? ' Full' : ''}
      </span>
    </div>
  );
}
