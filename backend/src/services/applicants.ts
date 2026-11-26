import { write_audit } from '../audit';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';
import { insert_tail, move_to_list, move_within_list, to_array } from '../linked_list';
import { MEDIA_URL_PATTERN } from '../uploads';
import {
  clean_text,
  parse_paging,
  valid_bool,
  valid_enum,
  valid_id,
  type Paging,
} from '../validate';
import { is_event_open } from './events';
import { notify, notify_admins } from './notifications';

export const STATUSES = ['pending', 'approved', 'rejected', 'withdrawn'] as const;
export type Status = (typeof STATUSES)[number];

export interface ApplicantRow {
  id: number;
  user_id: number;
  category_id: number;
  stage_id: number;
  name: string;
  talent: string;
  media_url: string | null;
  reason: string | null;
  status: Status;
  reject_reason: string | null;
  is_flagged: number;
  score: number | null;
  audition_slot: string | null;
  created_at: string;
}

export interface AdminApplicant extends ApplicantRow {
  email: string;
  avatar_url: string | null;
  phone: string | null;
  birthdate: string | null;
  gender: string | null;
  category_name: string;
  event_name: string;
  stage_name: string;
}

export interface UserApplication {
  id: number;
  category_id: number;
  category_name: string;
  event_name: string;
  stage_id: number;
  stage_name: string;
  name: string;
  talent: string;
  media_url: string | null;
  reason: string | null;
  status: Status;
  reject_reason: string | null;
  score: number | null;
  audition_slot: string | null;
  created_at: string;
}

const COLUMNS =
  'id, user_id, category_id, stage_id, name, talent, media_url, reason, status, reject_reason, is_flagged, score, audition_slot, created_at';
const A_COLUMNS = COLUMNS.split(', ')
  .map((c) => `a.${c}`)
  .join(', ');
const ADMIN_FROM = `FROM applicant a
  JOIN users u ON u.id = a.user_id
  JOIN talent_category c ON c.id = a.category_id
  JOIN audition_event ev ON ev.id = c.event_id
  JOIN stage s ON s.id = a.stage_id`;
const ADMIN_SELECT = `SELECT ${A_COLUMNS}, u.email AS email, u.avatar_url AS avatar_url, u.phone AS phone, u.birthdate AS birthdate, u.gender AS gender, c.name AS category_name, ev.name AS event_name, s.name AS stage_name ${ADMIN_FROM}`;

export function load_applicant(db: Db, id: number): ApplicantRow {
  const row = db
    .prepare(`SELECT ${COLUMNS} FROM applicant WHERE id = ? AND deleted_at IS NULL`)
    .get(id) as unknown as ApplicantRow | undefined;
  if (!row) throw not_found('applicant');
  return row;
}

export function admin_applicant(db: Db, id: number): AdminApplicant {
  const row = db
    .prepare(`${ADMIN_SELECT} WHERE a.id = ? AND a.deleted_at IS NULL`)
    .get(id) as unknown as AdminApplicant | undefined;
  if (!row) throw not_found('applicant');
  return row;
}

function user_view(db: Db, id: number): UserApplication {
  const row = db
    .prepare(
      `SELECT a.id, a.category_id, c.name AS category_name, ev.name AS event_name, a.stage_id, s.name AS stage_name,
              a.name, a.talent, a.media_url, a.reason, a.status, a.reject_reason, a.score,
              a.audition_slot, a.created_at
       FROM applicant a
       JOIN talent_category c ON c.id = a.category_id
       JOIN audition_event ev ON ev.id = c.event_id
       JOIN stage s ON s.id = a.stage_id
       WHERE a.id = ? AND a.deleted_at IS NULL`,
    )
    .get(id) as unknown as UserApplication | undefined;
  if (!row) throw not_found('application');
  return row;
}

function assert_no_other_active(db: Db, row: ApplicantRow, category_id: number): void {
  const other = db
    .prepare(
      `SELECT id FROM applicant
       WHERE user_id = ? AND category_id = ? AND id != ?
         AND status IN ('pending', 'approved') AND deleted_at IS NULL`,
    )
    .get(row.user_id, category_id, row.id);
  if (other) {
    throw new AppError(
      409,
      'user_has_active_application',
      'this user already has an active application in that category',
    );
  }
}

export interface ApplyInput {
  category_id: number;
  name: string;
  talent: string;
  reason: string;
  media_url: string | null;
}

export function parse_apply_input(body: Record<string, unknown>): ApplyInput {
  let media_url: string | null = null;
  if (body.media_url !== undefined && body.media_url !== null && body.media_url !== '') {
    media_url = clean_text(body.media_url, 'media_url', { max: 200 });
    if (!MEDIA_URL_PATTERN.test(media_url)) {
      throw new AppError(400, 'validation_error', 'media_url must come from an upload', {
        field: 'media_url',
      });
    }
  }
  return {
    category_id: valid_id(body.category_id, 'category_id'),
    name: clean_text(body.name, 'name', { max: 100 }),
    talent: clean_text(body.talent, 'talent', { max: 100 }),
    reason: clean_text(body.reason, 'reason', { max: 500 }),
    media_url,
  };
}

export function apply(
  db: Db,
  user_id: number,
  input: ApplyInput,
  now: Date = new Date(),
): UserApplication {
  return transaction(db, () => {
    const category = db
      .prepare(
        `SELECT c.id AS id, c.name AS name, e.is_active AS is_active,
                e.open_date AS open_date, e.close_date AS close_date
         FROM talent_category c JOIN audition_event e ON e.id = c.event_id WHERE c.id = ?`,
      )
      .get(input.category_id) as unknown as
      | { id: number; name: string; is_active: number; open_date: string | null; close_date: string | null }
      | undefined;
    if (!category) throw not_found('category');
    if (!is_event_open(category, now)) {
      throw new AppError(409, 'event_closed', 'applications are closed for this event');
    }
    const existing = db
      .prepare(
        `SELECT id FROM applicant
         WHERE user_id = ? AND category_id = ? AND status IN ('pending', 'approved') AND deleted_at IS NULL`,
      )
      .get(user_id, input.category_id);
    if (existing) {
      throw new AppError(409, 'already_applied', 'you already have an active application in this category');
    }
    const first_stage = to_array(db, 'stage', input.category_id)[0];
    if (!first_stage) {
      throw new AppError(409, 'category_not_ready', 'this category has no stages yet');
    }
    const result = db
      .prepare(
        `INSERT INTO applicant (user_id, category_id, stage_id, name, talent, media_url, reason)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(user_id, input.category_id, first_stage.id, input.name, input.talent, input.media_url, input.reason ?? null);
    const id = Number(result.lastInsertRowid);
    insert_tail(db, 'applicant', first_stage.id, id);
    write_audit(db, { actor_id: user_id, action: 'applicant.apply', applicant_id: id, to_stage_id: first_stage.id });
    notify_admins(db, 'new_application', `${input.name} applied to ${category.name}`);
    return user_view(db, id);
  });
}

export function withdraw(db: Db, user_id: number, id: number): UserApplication {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    if (row.user_id !== user_id) throw not_found('application');
    if (row.status !== 'pending' && row.status !== 'approved') {
      throw new AppError(409, 'cannot_withdraw', `a ${row.status} application cannot be withdrawn`);
    }
    db.prepare("UPDATE applicant SET status = 'withdrawn' WHERE id = ?").run(id);
    write_audit(db, { actor_id: user_id, action: 'applicant.withdraw', applicant_id: id, from_stage_id: row.stage_id });
    notify_admins(db, 'withdrawal', `${row.name} withdrew their application`);
    return user_view(db, id);
  });
}

export function user_applications(db: Db, user_id: number): UserApplication[] {
  return db
    .prepare(
      `SELECT a.id, a.category_id, c.name AS category_name, ev.name AS event_name, a.stage_id, s.name AS stage_name,
              a.name, a.talent, a.media_url, a.reason, a.status, a.reject_reason, a.score,
              a.audition_slot, a.created_at
       FROM applicant a
       JOIN talent_category c ON c.id = a.category_id
       JOIN audition_event ev ON ev.id = c.event_id
       JOIN stage s ON s.id = a.stage_id
       WHERE a.user_id = ? AND a.deleted_at IS NULL ORDER BY a.id DESC`,
    )
    .all(user_id) as unknown as UserApplication[];
}

function block_withdrawn(row: ApplicantRow): void {
  if (row.status === 'withdrawn') {
    throw new AppError(409, 'withdrawn', 'this application was withdrawn');
  }
}

export function approve(db: Db, actor_id: number, id: number): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    block_withdrawn(row);
    if (row.status === 'approved') throw new AppError(409, 'already_approved', 'already approved');
    assert_no_other_active(db, row, row.category_id);
    db.prepare("UPDATE applicant SET status = 'approved', reject_reason = NULL WHERE id = ?").run(id);
    write_audit(db, { actor_id, action: 'applicant.approve', applicant_id: id, to_stage_id: row.stage_id });
    notify(db, row.user_id, 'status', 'your application was approved');
    return admin_applicant(db, id);
  });
}

export function reject(db: Db, actor_id: number, id: number, reason: string): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    block_withdrawn(row);
    if (row.status === 'rejected') throw new AppError(409, 'already_rejected', 'already rejected');
    db.prepare("UPDATE applicant SET status = 'rejected', reject_reason = ? WHERE id = ?").run(reason, id);
    write_audit(db, { actor_id, action: 'applicant.reject', applicant_id: id, from_stage_id: row.stage_id });
    notify(db, row.user_id, 'status', 'your application was rejected');
    return admin_applicant(db, id);
  });
}

export function call_back(db: Db, actor_id: number, id: number): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    if (row.status !== 'rejected') {
      throw new AppError(409, 'not_rejected', 'only rejected applicants can be called back');
    }
    assert_no_other_active(db, row, row.category_id);
    db.prepare("UPDATE applicant SET status = 'pending', reject_reason = NULL WHERE id = ?").run(id);
    move_to_list(db, 'applicant', id, row.stage_id, null);
    write_audit(db, { actor_id, action: 'applicant.callback', applicant_id: id, to_stage_id: row.stage_id });
    notify(db, row.user_id, 'status', 'you were called back, your application is pending again');
    return admin_applicant(db, id);
  });
}

function slot_has_started(slot: string, now: Date = new Date()): boolean {
  const latest_today = new Date(now.getTime() + 14 * 3600 * 1000).toISOString().slice(0, 10);
  return slot.slice(0, 10) <= latest_today;
}

export function set_score(db: Db, actor_id: number, id: number, score: number): { applicant: AdminApplicant } {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    block_withdrawn(row);
    if (row.status !== 'approved') {
      throw new AppError(409, 'not_approved', 'approve the applicant before scoring');
    }
    if (!row.audition_slot) {
      throw new AppError(409, 'no_slot', 'schedule the audition before scoring');
    }
    if (!slot_has_started(row.audition_slot)) {
      throw new AppError(409, 'slot_not_reached', 'scoring opens on the audition date');
    }
    db.prepare('UPDATE applicant SET score = ? WHERE id = ?').run(score, id);
    write_audit(db, { actor_id, action: 'applicant.score', applicant_id: id, to_stage_id: row.stage_id });
    return { applicant: admin_applicant(db, id) };
  });
}

export function advance(db: Db, actor_id: number, id: number): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    block_withdrawn(row);
    if (row.status !== 'approved') {
      throw new AppError(409, 'not_approved', 'only approved applicants can move on');
    }
    const stage = db
      .prepare('SELECT pass_score, next_id FROM stage WHERE id = ? AND deleted_at IS NULL')
      .get(row.stage_id) as unknown as { pass_score: number; next_id: number | null } | undefined;
    if (!stage) throw not_found('stage');
    if (row.score === null) throw new AppError(409, 'not_scored', 'score the applicant first');
    if (row.score < stage.pass_score) {
      throw new AppError(409, 'below_pass_score', `the score must be at least ${stage.pass_score}`);
    }
    if (stage.next_id === null) throw new AppError(409, 'last_stage', 'this is the last stage');
    const next = db
      .prepare('SELECT id, name FROM stage WHERE id = ? AND deleted_at IS NULL')
      .get(stage.next_id) as unknown as { id: number; name: string } | undefined;
    if (!next) throw new AppError(409, 'last_stage', 'this is the last stage');
    move_to_list(db, 'applicant', id, next.id, null);
    db.prepare(
      "UPDATE applicant SET status = 'pending', score = NULL, audition_slot = NULL, reject_reason = NULL WHERE id = ?",
    ).run(id);
    write_audit(db, {
      actor_id,
      action: 'applicant.advance',
      applicant_id: id,
      from_stage_id: row.stage_id,
      to_stage_id: next.id,
    });
    notify(db, row.user_id, 'status', `you advanced to ${next.name}`);
    return admin_applicant(db, id);
  });
}

export function set_flag(db: Db, actor_id: number, id: number, flagged: boolean): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    db.prepare('UPDATE applicant SET is_flagged = ? WHERE id = ?').run(flagged ? 1 : 0, id);
    write_audit(db, {
      actor_id,
      action: flagged ? 'applicant.flag' : 'applicant.unflag',
      applicant_id: id,
      to_stage_id: row.stage_id,
    });
    return admin_applicant(db, id);
  });
}

export function set_slot(db: Db, actor_id: number, id: number, slot: string | null): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    block_withdrawn(row);
    db.prepare('UPDATE applicant SET audition_slot = ? WHERE id = ?').run(slot, id);
    write_audit(db, { actor_id, action: 'applicant.slot', applicant_id: id, to_stage_id: row.stage_id });
    if (slot) notify(db, row.user_id, 'schedule', `your audition is scheduled for ${slot}`);
    return admin_applicant(db, id);
  });
}

export function move_applicant(
  db: Db,
  actor_id: number,
  id: number,
  target_stage_id: number,
  position: number | null = null,
): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    if (row.stage_id === target_stage_id) {
      throw new AppError(400, 'same_stage', 'the applicant is already in that stage');
    }
    const target = db
      .prepare('SELECT category_id FROM stage WHERE id = ? AND deleted_at IS NULL')
      .get(target_stage_id) as unknown as { category_id: number } | undefined;
    if (!target) throw new AppError(404, 'target_not_found', 'target stage not found');
    if (
      target.category_id !== row.category_id &&
      (row.status === 'pending' || row.status === 'approved')
    ) {
      assert_no_other_active(db, row, target.category_id);
    }
    move_to_list(db, 'applicant', id, target_stage_id, position);
    write_audit(db, {
      actor_id,
      action: 'applicant.move',
      applicant_id: id,
      from_stage_id: row.stage_id,
      to_stage_id: target_stage_id,
    });
    return admin_applicant(db, id);
  });
}

export function reorder_applicant(
  db: Db,
  actor_id: number,
  id: number,
  position: number,
): AdminApplicant {
  return transaction(db, () => {
    const row = load_applicant(db, id);
    move_within_list(db, 'applicant', id, position);
    write_audit(db, {
      actor_id,
      action: 'applicant.reorder',
      applicant_id: id,
      from_stage_id: row.stage_id,
      to_stage_id: row.stage_id,
    });
    return admin_applicant(db, id);
  });
}

export const BULK_ACTIONS = ['approve', 'reject', 'move', 'flag'] as const;

export interface BulkInput {
  ids: number[];
  action: (typeof BULK_ACTIONS)[number];
  reason?: string;
  target_stage_id?: number;
  flagged?: boolean;
}

export function parse_bulk_input(body: Record<string, unknown>): BulkInput {
  if (!Array.isArray(body.ids) || body.ids.length === 0 || body.ids.length > 200) {
    throw new AppError(400, 'validation_error', 'ids must be a list of 1 to 200 applicants', { field: 'ids' });
  }
  const ids = [...new Set(body.ids.map((v) => valid_id(v, 'ids')))];
  const action = valid_enum(body.action, 'action', BULK_ACTIONS);
  const input: BulkInput = { ids, action };
  if (action === 'reject') input.reason = clean_text(body.reason, 'reason', { max: 500 });
  if (action === 'move') input.target_stage_id = valid_id(body.target_stage_id, 'target_stage_id');
  if (action === 'flag') input.flagged = valid_bool(body.flagged, 'flagged');
  return input;
}

export function bulk_action(db: Db, actor_id: number, input: BulkInput): { processed: number } {
  return transaction(db, () => {
    for (const id of input.ids) {
      try {
        if (input.action === 'approve') approve(db, actor_id, id);
        else if (input.action === 'reject') reject(db, actor_id, id, input.reason ?? '');
        else if (input.action === 'move') move_applicant(db, actor_id, id, input.target_stage_id ?? 0);
        else set_flag(db, actor_id, id, input.flagged ?? false);
      } catch (err) {
        if (err instanceof AppError) {
          throw new AppError(err.status, err.code, `${err.message} (applicant ${id})`, { id });
        }
        throw err;
      }
    }
    return { processed: input.ids.length };
  });
}

export const SORTS = ['created_at', 'name', 'score', 'status', 'id'] as const;

export interface ListFilters {
  event_id?: number;
  category_id?: number;
  stage_id?: number;
  status?: Status;
  flagged?: boolean;
  q?: string;
  sort: (typeof SORTS)[number];
  dir: 'asc' | 'desc';
}

export function parse_list_query(query: Record<string, unknown>): ListFilters {
  const filters: ListFilters = {
    sort: query.sort === undefined ? 'created_at' : valid_enum(query.sort, 'sort', SORTS),
    dir: query.dir === undefined ? 'desc' : valid_enum(query.dir, 'dir', ['asc', 'desc'] as const),
  };
  if (query.event_id !== undefined) filters.event_id = valid_id(query.event_id, 'event_id');
  if (query.category_id !== undefined) filters.category_id = valid_id(query.category_id, 'category_id');
  if (query.stage_id !== undefined) filters.stage_id = valid_id(query.stage_id, 'stage_id');
  if (query.status !== undefined) filters.status = valid_enum(query.status, 'status', STATUSES);
  if (query.flagged !== undefined) filters.flagged = valid_bool(query.flagged, 'flagged');
  if (query.q !== undefined && query.q !== '') filters.q = clean_text(query.q, 'q', { max: 100 });
  return filters;
}

function build_where(filters: ListFilters): { sql: string; params: Array<string | number> } {
  const clauses = ['a.deleted_at IS NULL'];
  const params: Array<string | number> = [];
  if (filters.event_id !== undefined) {
    clauses.push('c.event_id = ?');
    params.push(filters.event_id);
  }
  if (filters.category_id !== undefined) {
    clauses.push('a.category_id = ?');
    params.push(filters.category_id);
  }
  if (filters.stage_id !== undefined) {
    clauses.push('a.stage_id = ?');
    params.push(filters.stage_id);
  }
  if (filters.status !== undefined) {
    clauses.push('a.status = ?');
    params.push(filters.status);
  }
  if (filters.flagged !== undefined) {
    clauses.push('a.is_flagged = ?');
    params.push(filters.flagged ? 1 : 0);
  }
  if (filters.q !== undefined) {
    const pattern = `%${filters.q.replace(/[\\%_]/g, '\\$&')}%`;
    clauses.push("(a.name LIKE ? ESCAPE '\\' OR a.talent LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
    params.push(pattern, pattern, pattern);
  }
  return { sql: clauses.join(' AND '), params };
}

function order_by(filters: ListFilters): string {
  const dir = filters.dir === 'asc' ? 'ASC' : 'DESC';
  if (filters.sort === 'score') return `a.score IS NULL, a.score ${dir}, a.id ASC`;
  return `a.${filters.sort} ${dir}, a.id ASC`;
}

export function list_applicants(
  db: Db,
  filters: ListFilters,
  paging: Paging | null,
): { items: AdminApplicant[]; total: number; page: number; page_size: number } {
  const where = build_where(filters);
  const total = (
    db
      .prepare(`SELECT COUNT(*) AS n ${ADMIN_FROM} WHERE ${where.sql}`)
      .get(...where.params) as unknown as { n: number }
  ).n;
  const limit = paging ? paging.page_size : 50000;
  const offset = paging ? paging.offset : 0;
  const items = db
    .prepare(`${ADMIN_SELECT} WHERE ${where.sql} ORDER BY ${order_by(filters)} LIMIT ? OFFSET ?`)
    .all(...where.params, limit, offset) as unknown as AdminApplicant[];
  return { items, total, page: paging?.page ?? 1, page_size: paging?.page_size ?? items.length };
}

function avatar_map(db: Db, user_ids: number[]): Map<number, string | null> {
  const map = new Map<number, string | null>();
  if (user_ids.length === 0) return map;
  const marks = user_ids.map(() => '?').join(', ');
  const found = db
    .prepare(`SELECT id, avatar_url FROM users WHERE id IN (${marks})`)
    .all(...user_ids) as unknown as Array<{ id: number; avatar_url: string | null }>;
  for (const u of found) map.set(u.id, u.avatar_url);
  return map;
}

export interface StageCard {
  id: number;
  user_id: number;
  name: string;
  talent: string;
  media_url: string | null;
  avatar_url: string | null;
  status: Status;
  reject_reason: string | null;
  score: number | null;
  is_flagged: boolean;
  audition_slot: string | null;
  position: number;
}

export function parse_stage_query(query: Record<string, unknown>): {
  status?: Status;
  flagged?: boolean;
  q?: string;
  paging: Paging;
} {
  const out: { status?: Status; flagged?: boolean; q?: string; paging: Paging } = {
    paging: parse_paging(query),
  };
  if (query.status !== undefined) out.status = valid_enum(query.status, 'status', STATUSES);
  if (query.flagged !== undefined) out.flagged = valid_bool(query.flagged, 'flagged');
  if (query.q !== undefined && query.q !== '') out.q = clean_text(query.q, 'q', { max: 100 });
  return out;
}

export function stage_applicants(
  db: Db,
  stage_id: number,
  filters: { status?: Status; flagged?: boolean; q?: string },
  paging: Paging,
): { items: StageCard[]; total: number; page: number; page_size: number } {
  const stage = db
    .prepare('SELECT id FROM stage WHERE id = ? AND deleted_at IS NULL')
    .get(stage_id);
  if (!stage) throw not_found('stage');
  const needle = filters.q?.toLowerCase();
  const rows = to_array(db, 'applicant', stage_id);
  const avatars = avatar_map(db, rows.map((r) => r.user_id as number));
  const cards = rows
    .map(
      (row): StageCard => ({
        id: row.id,
        user_id: row.user_id as number,
        name: row.name as string,
        talent: row.talent as string,
        media_url: (row.media_url as string | null) ?? null,
        avatar_url: avatars.get(row.user_id as number) ?? null,
        status: row.status as Status,
        reject_reason: (row.reject_reason as string | null) ?? null,
        score: (row.score as number | null) ?? null,
        is_flagged: row.is_flagged === 1,
        audition_slot: (row.audition_slot as string | null) ?? null,
        position: row.position,
      }),
    )
    .filter(
      (card) =>
        (filters.status === undefined || card.status === filters.status) &&
        (filters.flagged === undefined || card.is_flagged === filters.flagged) &&
        (needle === undefined ||
          card.name.toLowerCase().includes(needle) ||
          card.talent.toLowerCase().includes(needle)),
    );
  return {
    items: cards.slice(paging.offset, paging.offset + paging.page_size),
    total: cards.length,
    page: paging.page,
    page_size: paging.page_size,
  };
}
