import type { Status } from '../api/types';

export function format_date(value: string | null | undefined): string {
  if (!value) return 'Not Set';
  const date = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(date.getTime())) return 'Not Set';
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function format_datetime(value: string | null | undefined): string {
  if (!value) return 'Not Set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not Set';
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function format_score(value: number | null | undefined): string {
  return value === null || value === undefined ? 'No Score' : String(value);
}

export const STATUS_LABEL: Record<Status, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function action_label(action: string): string {
  return action
    .replace(/[._]/g, ' ')
    .split(' ')
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join(' ');
}

const SMALL_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'if', 'in', 'nor', 'of', 'on', 'or', 'the', 'to', 'vs', 'via']);
const PARTICLE_AFTER = new Set(['log', 'sign']);

function upper_first(word: string): string {
  return word.replace(/[A-Za-z]/, (c) => c.toUpperCase());
}

export function title_case(text: string): string {
  const sentences = text.match(/[.!?](\s|$)/g)?.length ?? 0;
  if (sentences >= 3) return text.replace(/(^\s*|[.!?]\s+)([a-z])/g, (_, lead: string, c: string) => lead + c.toUpperCase());
  let first = true;
  let prev = '';
  return text
    .split(/(\s+)/)
    .map((part) => {
      if (/^\s*$/.test(part)) return part;
      const bare = part.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').toLowerCase();
      const keep = /[a-z][._][a-z]/i.test(part);
      const lower = !first && SMALL_WORDS.has(bare) && !PARTICLE_AFTER.has(prev);
      first = false;
      prev = bare;
      return keep || lower ? part : upper_first(part);
    })
    .join('');
}
