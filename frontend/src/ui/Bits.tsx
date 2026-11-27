import type { ReactNode } from 'react';
import type { Status } from '../api/types';
import { STATUS_LABEL } from '../lib/format';
import { Icon, type IconName } from './Icon';

const STATUS_ICON: Record<Status, IconName> = {
  pending: 'clock',
  approved: 'check',
  rejected: 'close',
  withdrawn: 'minus',
};

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="badge" data-status={status}>
      <Icon name={STATUS_ICON[status]} size={12} />
      {STATUS_LABEL[status]}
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

export function Avatar({ name, url, size = 'md' }: { name: string; url: string | null; size?: 'md' | 'lg' | 'xl' }) {
  const cls = size === 'md' ? 'avatar' : `avatar avatar-${size}`;
  if (url) return <img className={cls} src={url} alt="" loading="lazy" />;
  return (
    <span className={`${cls} avatar-fallback`} aria-hidden="true">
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

export function TalentMedia({ url, name }: { url: string | null; name: string }) {
  if (!url) {
    return (
      <div className="queue-empty">
        <Icon name="camera" size={32} />
        <strong>No Talent Entry</strong>
        <span className="muted">This Applicant Did Not Upload a Photo or Video</span>
      </div>
    );
  }
  if (/\.(mp4|webm)$/.test(url)) return <video key={url} src={url} controls preload="metadata" playsInline />;
  return <img src={url} alt={`Talent Entry of ${name}`} />;
}
