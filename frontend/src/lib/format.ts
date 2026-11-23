import type { Status } from '../api/types';

export function format_date(value: string | null | undefined): string {
  if (!value) return 'not set';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return 'not set';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function format_datetime(value: string | null | undefined): string {
  if (!value) return 'not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'not set';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function format_score(value: number | null | undefined): string {
  return value === null || value === undefined ? 'no score' : String(value);
}

export const STATUS_LABEL: Record<Status, string> = {
  pending: 'pending',
  approved: 'approved',
  rejected: 'rejected',
  withdrawn: 'withdrawn',
};

export function action_label(action: string): string {
  return action.replace(/[._]/g, ' ');
}
