import { write_audit } from '../audit';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';
import { insert_tail, move_within_list, to_array, unlink, type ListRow } from '../linked_list';
import { get_category } from './events';

export interface StageCounts {
  pending: number;
  approved: number;
  rejected: number;
  withdrawn: number;
  total: number;
}

export interface StageView {
  id: number;
  category_id: number;
  name: string;
  quota: number;
  pass_score: number;
  position: number;
  prev_id: number | null;
  next_id: number | null;
  counts: StageCounts;
  approved: number;
  full: boolean;
}

export interface StageInput {
  name: string;
  quota: number;
  pass_score: number;
}

function empty_counts(): StageCounts {
  return { pending: 0, approved: 0, rejected: 0, withdrawn: 0, total: 0 };
}

function counts_by_stage(db: Db, category_id: number): Map<number, StageCounts> {
  const rows = db
    .prepare(
      `SELECT stage_id, status, COUNT(*) AS n FROM applicant
       WHERE category_id = ? AND deleted_at IS NULL GROUP BY stage_id, status`,
    )
    .all(category_id) as unknown as Array<{ stage_id: number; status: keyof StageCounts; n: number }>;
  const map = new Map<number, StageCounts>();
  for (const row of rows) {
    const counts = map.get(row.stage_id) ?? empty_counts();
    counts[row.status] += row.n;
    counts.total += row.n;
    map.set(row.stage_id, counts);
  }
  return map;
}

function to_view(row: ListRow, counts: StageCounts): StageView {
  const quota = row.quota as number;
  return {
    id: row.id,
    category_id: row.category_id as number,
    name: row.name as string,
    quota,
    pass_score: row.pass_score as number,
    position: row.position,
    prev_id: row.prev_id,
    next_id: row.next_id,
    counts,
    approved: counts.approved,
    full: counts.approved >= quota,
  };
}

export function board(db: Db, category_id: number): StageView[] {
  get_category(db, category_id);
  const counts = counts_by_stage(db, category_id);
  return to_array(db, 'stage', category_id).map((row) =>
    to_view(row, counts.get(row.id) ?? empty_counts()),
  );
}

export function get_stage(db: Db, id: number): { id: number; category_id: number; quota: number; pass_score: number; name: string } {
  const row = db
    .prepare('SELECT id, category_id, name, quota, pass_score FROM stage WHERE id = ? AND deleted_at IS NULL')
    .get(id) as unknown as
    | { id: number; category_id: number; name: string; quota: number; pass_score: number }
    | undefined;
  if (!row) throw not_found('stage');
  return row;
}

export function create_stage(
  db: Db,
  actor_id: number,
  category_id: number,
  input: StageInput,
): StageView[] {
  return transaction(db, () => {
    get_category(db, category_id);
    const result = db
      .prepare('INSERT INTO stage (category_id, name, quota, pass_score) VALUES (?, ?, ?, ?)')
      .run(category_id, input.name, input.quota, input.pass_score);
    const id = Number(result.lastInsertRowid);
    insert_tail(db, 'stage', category_id, id);
    write_audit(db, { actor_id, action: 'stage.create', to_stage_id: id });
    return board(db, category_id);
  });
}

export function update_stage(
  db: Db,
  actor_id: number,
  id: number,
  patch: Partial<StageInput>,
): StageView[] {
  return transaction(db, () => {
    const current = get_stage(db, id);
    db.prepare('UPDATE stage SET name = ?, quota = ?, pass_score = ? WHERE id = ?').run(
      patch.name ?? current.name,
      patch.quota ?? current.quota,
      patch.pass_score ?? current.pass_score,
      id,
    );
    write_audit(db, { actor_id, action: 'stage.update', to_stage_id: id });
    return board(db, current.category_id);
  });
}

export function delete_stage(db: Db, actor_id: number, id: number): StageView[] {
  return transaction(db, () => {
    const current = get_stage(db, id);
    const live = (
      db
        .prepare('SELECT COUNT(*) AS n FROM applicant WHERE stage_id = ? AND deleted_at IS NULL')
        .get(id) as unknown as { n: number }
    ).n;
    if (live > 0) {
      throw new AppError(
        409,
        'stage_not_empty',
        'move the applicants out of this stage before deleting it',
      );
    }
    unlink(db, 'stage', id);
    write_audit(db, { actor_id, action: 'stage.delete', from_stage_id: id });
    return board(db, current.category_id);
  });
}

export function reorder_stage(
  db: Db,
  actor_id: number,
  id: number,
  position: number,
): StageView[] {
  return transaction(db, () => {
    const current = get_stage(db, id);
    move_within_list(db, 'stage', id, position);
    write_audit(db, { actor_id, action: 'stage.reorder', from_stage_id: id, to_stage_id: id });
    return board(db, current.category_id);
  });
}
