import { open_db, type Db } from '../src/db';
import { insert_tail, type ListKind } from '../src/linked_list';

export function make_db(): Db {
  return open_db(':memory:');
}

export function make_user(db: Db, email: string): number {
  const result = db
    .prepare("INSERT INTO users (email, password_hash, role) VALUES (?, 'x', 'user')")
    .run(email);
  return Number(result.lastInsertRowid);
}

export function make_category(db: Db, name = 'singing'): number {
  const event = db.prepare("INSERT INTO audition_event (name) VALUES ('event')").run();
  const result = db
    .prepare('INSERT INTO talent_category (event_id, name) VALUES (?, ?)')
    .run(Number(event.lastInsertRowid), name);
  return Number(result.lastInsertRowid);
}

export function make_stage(db: Db, category_id: number, name: string): number {
  const result = db
    .prepare('INSERT INTO stage (category_id, name) VALUES (?, ?)')
    .run(category_id, name);
  const id = Number(result.lastInsertRowid);
  insert_tail(db, 'stage', category_id, id);
  return id;
}

let counter = 0;

export function make_applicant(db: Db, stage_id: number, name: string, user_id?: number): number {
  counter += 1;
  const owner = user_id ?? make_user(db, `applicant${counter}@test.local`);
  const stage = db.prepare('SELECT category_id FROM stage WHERE id = ?').get(stage_id) as {
    category_id: number;
  };
  const result = db
    .prepare(
      'INSERT INTO applicant (user_id, category_id, stage_id, name, talent) VALUES (?, ?, ?, ?, ?)',
    )
    .run(owner, stage.category_id, stage_id, name, 'talent');
  const id = Number(result.lastInsertRowid);
  insert_tail(db, 'applicant', stage_id, id);
  return id;
}

export function ids(rows: Array<{ id: number }>): number[] {
  return rows.map((r) => r.id);
}

export function kind_table(kind: ListKind): string {
  return kind === 'stage' ? 'stage' : 'applicant';
}
