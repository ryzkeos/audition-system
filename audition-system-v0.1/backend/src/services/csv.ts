import type { Db } from '../db';
import { list_applicants, type ListFilters } from './applicants';
import { overview } from './overview';

function cell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = typeof value === 'boolean' ? (value ? 'true' : 'false') : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function to_csv(columns: string[], rows: Array<Record<string, unknown>>): string {
  const lines = [columns.map(cell).join(',')];
  for (const row of rows) lines.push(columns.map((c) => cell(row[c])).join(','));
  return `${lines.join('\r\n')}\r\n`;
}

const APPLICANT_COLUMNS = [
  'id',
  'name',
  'email',
  'talent',
  'category_name',
  'stage_name',
  'status',
  'reject_reason',
  'score',
  'is_flagged',
  'audition_slot',
  'created_at',
];

export function applicants_csv(db: Db, filters: ListFilters): string {
  const { items } = list_applicants(db, filters, null);
  return to_csv(
    APPLICANT_COLUMNS,
    items.map((row) => ({ ...row, is_flagged: row.is_flagged === 1 })),
  );
}

const OVERVIEW_COLUMNS = [
  'category_name',
  'stage_name',
  'position',
  'quota',
  'pass_score',
  'total',
  'pending',
  'approved',
  'rejected',
  'withdrawn',
  'full',
];

export function overview_csv(db: Db): string {
  const data = overview(db);
  return to_csv(
    OVERVIEW_COLUMNS,
    data.by_stage.map((s) => ({ ...s, ...s.counts })),
  );
}
