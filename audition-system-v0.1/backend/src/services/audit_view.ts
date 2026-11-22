import type { Db } from '../db';
import { clean_text, valid_id, type Paging } from '../validate';

export interface AuditRow {
  id: number;
  actor_id: number | null;
  actor_email: string | null;
  action: string;
  applicant_id: number | null;
  from_stage_id: number | null;
  to_stage_id: number | null;
  created_at: string;
}

export interface AuditFilters {
  actor_id?: number;
  applicant_id?: number;
  action?: string;
}

export function parse_audit_query(query: Record<string, unknown>): AuditFilters {
  const filters: AuditFilters = {};
  if (query.actor_id !== undefined) filters.actor_id = valid_id(query.actor_id, 'actor_id');
  if (query.applicant_id !== undefined) filters.applicant_id = valid_id(query.applicant_id, 'applicant_id');
  if (query.action !== undefined && query.action !== '') {
    filters.action = clean_text(query.action, 'action', { max: 60 });
  }
  return filters;
}

export function list_audit(
  db: Db,
  filters: AuditFilters,
  paging: Paging,
): { items: AuditRow[]; total: number; page: number; page_size: number } {
  const clauses: string[] = ['1 = 1'];
  const params: Array<string | number> = [];
  if (filters.actor_id !== undefined) {
    clauses.push('l.actor_id = ?');
    params.push(filters.actor_id);
  }
  if (filters.applicant_id !== undefined) {
    clauses.push('l.applicant_id = ?');
    params.push(filters.applicant_id);
  }
  if (filters.action !== undefined) {
    clauses.push("l.action LIKE ? ESCAPE '\\'");
    params.push(`${filters.action.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const where = clauses.join(' AND ');
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS n FROM audit_log l WHERE ${where}`)
      .get(...params) as unknown as { n: number }
  ).n;
  const items = db
    .prepare(
      `SELECT l.id, l.actor_id, u.email AS actor_email, l.action, l.applicant_id,
              l.from_stage_id, l.to_stage_id, l.created_at
       FROM audit_log l LEFT JOIN users u ON u.id = l.actor_id
       WHERE ${where} ORDER BY l.id DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, paging.page_size, paging.offset) as unknown as AuditRow[];
  return { items, total, page: paging.page, page_size: paging.page_size };
}
