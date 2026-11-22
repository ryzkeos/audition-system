import type { Db } from './db';

export interface AuditEntry {
  actor_id: number | null;
  action: string;
  applicant_id?: number | null;
  from_stage_id?: number | null;
  to_stage_id?: number | null;
}

export function write_audit(db: Db, entry: AuditEntry): void {
  db.prepare(
    `INSERT INTO audit_log (actor_id, action, applicant_id, from_stage_id, to_stage_id)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(
    entry.actor_id,
    entry.action,
    entry.applicant_id ?? null,
    entry.from_stage_id ?? null,
    entry.to_stage_id ?? null,
  );
}
