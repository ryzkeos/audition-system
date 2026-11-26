import { write_audit } from '../audit';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';

export interface EventRow {
  id: number;
  name: string;
  open_date: string | null;
  close_date: string | null;
  description: string | null;
  is_active: number;
}

export interface CategoryRow {
  id: number;
  event_id: number;
  name: string;
}

export interface EventInput {
  name: string;
  open_date: string | null;
  close_date: string | null;
  description: string | null;
}

function today(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type EventStatus = 'open' | 'upcoming' | 'ended';

export function event_status(
  event: Pick<EventRow, 'open_date' | 'close_date'>,
  now: Date = new Date(),
): EventStatus {
  const day = today(now);
  if (event.open_date && day < event.open_date) return 'upcoming';
  if (event.close_date && day > event.close_date) return 'ended';
  return 'open';
}

export function is_event_open(
  event: Pick<EventRow, 'is_active' | 'open_date' | 'close_date'>,
  now: Date = new Date(),
): boolean {
  if (event.is_active !== 1) return false;
  const day = today(now);
  if (event.open_date && day < event.open_date) return false;
  if (event.close_date && day > event.close_date) return false;
  return true;
}

function check_dates(open_date: string | null, close_date: string | null): void {
  if (open_date && close_date && close_date < open_date) {
    throw new AppError(400, 'validation_error', 'close_date must not be before open_date', {
      field: 'close_date',
    });
  }
}

export function get_event(db: Db, id: number): EventRow {
  const row = db
    .prepare('SELECT id, name, open_date, close_date, description, is_active FROM audition_event WHERE id = ?')
    .get(id) as unknown as EventRow | undefined;
  if (!row) throw not_found('event');
  return row;
}

export function list_events(db: Db): EventRow[] {
  return db
    .prepare('SELECT id, name, open_date, close_date, description, is_active FROM audition_event ORDER BY id DESC')
    .all() as unknown as EventRow[];
}

export function create_event(db: Db, actor_id: number, input: EventInput): EventRow {
  check_dates(input.open_date, input.close_date);
  return transaction(db, () => {
    const result = db
      .prepare(
        'INSERT INTO audition_event (name, open_date, close_date, description, is_active) VALUES (?, ?, ?, ?, 0)',
      )
      .run(input.name, input.open_date, input.close_date, input.description ?? null);
    write_audit(db, { actor_id, action: 'event.create' });
    return get_event(db, Number(result.lastInsertRowid));
  });
}

export function update_event(
  db: Db,
  actor_id: number,
  id: number,
  patch: Partial<EventInput>,
): EventRow {
  return transaction(db, () => {
    const current = get_event(db, id);
    const next: EventInput = {
      name: patch.name ?? current.name,
      open_date: patch.open_date === undefined ? current.open_date : patch.open_date,
      close_date: patch.close_date === undefined ? current.close_date : patch.close_date,
      description: patch.description === undefined ? current.description : patch.description,
    };
    check_dates(next.open_date, next.close_date);
    db.prepare(
      'UPDATE audition_event SET name = ?, open_date = ?, close_date = ?, description = ? WHERE id = ?',
    ).run(next.name, next.open_date, next.close_date, next.description, id);
    write_audit(db, { actor_id, action: 'event.update' });
    return get_event(db, id);
  });
}

export function set_event_open(db: Db, actor_id: number, id: number, open: boolean): EventRow {
  return transaction(db, () => {
    get_event(db, id);
    db.prepare('UPDATE audition_event SET is_active = ? WHERE id = ?').run(open ? 1 : 0, id);
    write_audit(db, { actor_id, action: open ? 'event.open' : 'event.close' });
    return get_event(db, id);
  });
}

export function list_categories(db: Db, event_id?: number): CategoryRow[] {
  if (event_id === undefined) {
    return db
      .prepare('SELECT id, event_id, name FROM talent_category ORDER BY id')
      .all() as unknown as CategoryRow[];
  }
  return db
    .prepare('SELECT id, event_id, name FROM talent_category WHERE event_id = ? ORDER BY id')
    .all(event_id) as unknown as CategoryRow[];
}

export function get_category(db: Db, id: number): CategoryRow {
  const row = db
    .prepare('SELECT id, event_id, name FROM talent_category WHERE id = ?')
    .get(id) as unknown as CategoryRow | undefined;
  if (!row) throw not_found('category');
  return row;
}

export function create_category(db: Db, actor_id: number, event_id: number, name: string): CategoryRow {
  return transaction(db, () => {
    get_event(db, event_id);
    const result = db
      .prepare('INSERT INTO talent_category (event_id, name) VALUES (?, ?)')
      .run(event_id, name);
    write_audit(db, { actor_id, action: 'category.create' });
    return get_category(db, Number(result.lastInsertRowid));
  });
}

export function rename_category(db: Db, actor_id: number, id: number, name: string): CategoryRow {
  return transaction(db, () => {
    get_category(db, id);
    db.prepare('UPDATE talent_category SET name = ? WHERE id = ?').run(name, id);
    write_audit(db, { actor_id, action: 'category.rename' });
    return get_category(db, id);
  });
}

export function list_open_events(
  db: Db,
  now: Date = new Date(),
): Array<EventRow & { categories: CategoryRow[] }> {
  return list_events(db)
    .filter((event) => is_event_open(event, now))
    .map((event) => ({ ...event, categories: list_categories(db, event.id) }));
}

const STATUS_ORDER: Record<EventStatus, number> = { open: 0, upcoming: 1, ended: 2 };

export function list_public_events(
  db: Db,
  now: Date = new Date(),
): Array<EventRow & { status: EventStatus; categories: CategoryRow[] }> {
  return list_events(db)
    .filter((event) => event.is_active === 1)
    .map((event) => ({
      ...event,
      status: event_status(event, now),
      categories: list_categories(db, event.id),
    }))
    .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.id - a.id);
}
