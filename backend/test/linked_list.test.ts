import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { transaction } from '../src/db';
import {
  insert_at,
  insert_tail,
  move_to_list,
  move_within_list,
  to_array,
  unlink,
  verify_links,
} from '../src/linked_list';
import { ids, make_applicant, make_category, make_db, make_stage, make_user } from './helpers';

function setup() {
  const db = make_db();
  const category = make_category(db);
  const stage_a = make_stage(db, category, 'a');
  const stage_b = make_stage(db, category, 'b');
  const stage_c = make_stage(db, category, 'c');
  return { db, category, stage_a, stage_b, stage_c };
}

describe('insert_tail and to_array', () => {
  it('appends in order and numbers positions', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    const list = to_array(db, 'stage', category);
    assert.deepEqual(ids(list), [stage_a, stage_b, stage_c]);
    assert.deepEqual(
      list.map((r) => r.position),
      [1, 2, 3],
    );
    assert.equal(list[0]?.prev_id, null);
    assert.equal(list[2]?.next_id, null);
  });

  it('returns an empty array for an empty list', () => {
    const db = make_db();
    assert.deepEqual(to_array(db, 'applicant', 999), []);
  });

  it('rejects a node that is already linked', () => {
    const { db, category, stage_b } = setup();
    assert.throws(() => insert_tail(db, 'stage', category, stage_b), { code: 'already_linked' });
  });

  it('rejects a node that belongs to another list', () => {
    const { db, category } = setup();
    const other = make_category(db, 'dance');
    const row = db.prepare('INSERT INTO stage (category_id, name) VALUES (?, ?)').run(other, 'x');
    assert.throws(() => insert_tail(db, 'stage', category, Number(row.lastInsertRowid)), {
      code: 'wrong_list',
    });
  });
});

describe('insert_at', () => {
  it('inserts at head, middle and tail', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    const make = (name: string) =>
      Number(
        db.prepare('INSERT INTO stage (category_id, name) VALUES (?, ?)').run(category, name)
          .lastInsertRowid,
      );
    const head = make('head');
    assert.deepEqual(ids(insert_at(db, 'stage', category, head, 1)), [head, stage_a, stage_b, stage_c]);
    const middle = make('middle');
    assert.deepEqual(ids(insert_at(db, 'stage', category, middle, 3)), [
      head,
      stage_a,
      middle,
      stage_b,
      stage_c,
    ]);
    const tail = make('tail');
    assert.deepEqual(ids(insert_at(db, 'stage', category, tail, 6)), [
      head,
      stage_a,
      middle,
      stage_b,
      stage_c,
      tail,
    ]);
    assert.ok(verify_links(db).ok);
  });

  it('rejects an out of range position and leaves the list untouched', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    const row = db.prepare('INSERT INTO stage (category_id, name) VALUES (?, ?)').run(category, 'n');
    const id = Number(row.lastInsertRowid);
    assert.throws(() => insert_at(db, 'stage', category, id, 9), { code: 'invalid_position' });
    assert.throws(() => insert_at(db, 'stage', category, id, 0), { code: 'invalid_position' });
    assert.throws(() => insert_at(db, 'stage', category, id, 1.5), { code: 'invalid_position' });
    unlink(db, 'stage', id);
    assert.deepEqual(ids(to_array(db, 'stage', category)), [stage_a, stage_b, stage_c]);
  });
});

describe('unlink', () => {
  it('removes head, middle and tail nodes, soft deletes them and keeps the chain valid', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    assert.deepEqual(ids(unlink(db, 'stage', stage_b)), [stage_a, stage_c]);
    assert.deepEqual(ids(unlink(db, 'stage', stage_a)), [stage_c]);
    assert.deepEqual(ids(unlink(db, 'stage', stage_c)), []);
    assert.ok(verify_links(db).ok);
    assert.deepEqual(to_array(db, 'stage', category), []);
  });

  it('keeps the row with empty pointers and a deleted_at stamp', () => {
    const { db, stage_b } = setup();
    unlink(db, 'stage', stage_b);
    const row = db
      .prepare('SELECT prev_id, next_id, deleted_at FROM stage WHERE id = ?')
      .get(stage_b) as { prev_id: number | null; next_id: number | null; deleted_at: string | null };
    assert.equal(row.prev_id, null);
    assert.equal(row.next_id, null);
    assert.notEqual(row.deleted_at, null);
  });

  it('cannot unlink the same node twice', () => {
    const { db, stage_b } = setup();
    unlink(db, 'stage', stage_b);
    assert.throws(() => unlink(db, 'stage', stage_b), { code: 'not_found' });
    assert.ok(verify_links(db).ok);
  });
});

describe('move_within_list', () => {
  it('moves forward and backward', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    assert.deepEqual(ids(move_within_list(db, 'stage', stage_a, 3)), [stage_b, stage_c, stage_a]);
    assert.deepEqual(ids(move_within_list(db, 'stage', stage_a, 1)), [stage_a, stage_b, stage_c]);
    assert.deepEqual(ids(move_within_list(db, 'stage', stage_c, 2)), [stage_a, stage_c, stage_b]);
    assert.ok(verify_links(db).ok);
    assert.equal(to_array(db, 'stage', category).length, 3);
  });

  it('rolls back completely on an invalid position', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    assert.throws(() => move_within_list(db, 'stage', stage_b, 10), { code: 'invalid_position' });
    assert.deepEqual(ids(to_array(db, 'stage', category)), [stage_a, stage_b, stage_c]);
    assert.ok(verify_links(db).ok);
  });
});

describe('move_to_list', () => {
  it('relinks an applicant to the tail of another stage and updates its category', () => {
    const { db, category, stage_a, stage_b } = setup();
    const other_category = make_category(db, 'dance');
    const other_stage = make_stage(db, other_category, 'dance stage');
    const first = make_applicant(db, stage_a, 'first');
    const second = make_applicant(db, stage_a, 'second');
    const existing = make_applicant(db, other_stage, 'existing');

    const result = move_to_list(db, 'applicant', first, other_stage);
    assert.deepEqual(ids(result.from), [second]);
    assert.deepEqual(ids(result.to), [existing, first]);
    const row = db.prepare('SELECT category_id, stage_id FROM applicant WHERE id = ?').get(first) as {
      category_id: number;
      stage_id: number;
    };
    assert.equal(row.category_id, other_category);
    assert.equal(row.stage_id, other_stage);

    const within = move_to_list(db, 'applicant', second, stage_b, 1);
    assert.deepEqual(ids(within.to), [second]);
    assert.equal(category > 0, true);
    assert.ok(verify_links(db).ok);
  });

  it('rejects a missing target and changes nothing', () => {
    const { db, stage_a } = setup();
    const id = make_applicant(db, stage_a, 'x');
    assert.throws(() => move_to_list(db, 'applicant', id, 9999), { code: 'target_not_found' });
    assert.deepEqual(ids(to_array(db, 'applicant', stage_a)), [id]);
  });

  it('rolls back when the active application rule is violated', () => {
    const { db, stage_a } = setup();
    const other_category = make_category(db, 'dance');
    const other_stage = make_stage(db, other_category, 'dance stage');
    const user = make_user(db, 'twice@test.local');
    const in_singing = make_applicant(db, stage_a, 'singing', user);
    make_applicant(db, other_stage, 'dancing', user);
    assert.throws(() => move_to_list(db, 'applicant', in_singing, other_stage));
    assert.deepEqual(ids(to_array(db, 'applicant', stage_a)), [in_singing]);
    assert.ok(verify_links(db).ok);
  });

  it('moves a stage to another category with its applicants', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    const other_category = make_category(db, 'dance');
    const applicant = make_applicant(db, stage_b, 'a');
    const result = move_to_list(db, 'stage', stage_b, other_category);
    assert.deepEqual(ids(result.from), [stage_a, stage_c]);
    assert.deepEqual(ids(result.to), [stage_b]);
    const row = db.prepare('SELECT category_id FROM applicant WHERE id = ?').get(applicant) as {
      category_id: number;
    };
    assert.equal(row.category_id, other_category);
    assert.equal(to_array(db, 'stage', category).length, 2);
    assert.ok(verify_links(db).ok);
  });
});

describe('transactions', () => {
  it('rolls back an outer transaction that wraps a list call', () => {
    const { db, category, stage_a, stage_b, stage_c } = setup();
    assert.throws(() =>
      transaction(db, () => {
        move_within_list(db, 'stage', stage_a, 3);
        throw new Error('abort');
      }),
    );
    assert.deepEqual(ids(to_array(db, 'stage', category)), [stage_a, stage_b, stage_c]);
  });
});

describe('verify_links', () => {
  it('reports a healthy database as ok', () => {
    const { db, stage_a } = setup();
    make_applicant(db, stage_a, 'x');
    const report = verify_links(db);
    assert.equal(report.ok, true);
    assert.equal(report.issue_count, 0);
    assert.equal(report.lists.length, 2);
  });

  it('detects a loop', () => {
    const { db, stage_a, stage_b, stage_c } = setup();
    db.prepare('UPDATE stage SET next_id = ? WHERE id = ?').run(stage_a, stage_c);
    db.prepare('UPDATE stage SET prev_id = ? WHERE id = ?').run(stage_c, stage_a);
    const codes = verify_links(db).lists.flatMap((l) => l.issues.map((i) => i.code));
    assert.ok(codes.includes('no_head'));
    assert.ok(codes.includes('loop'));
    assert.ok(stage_b > 0);
  });

  it('detects duplicate next_id and broken back links', () => {
    const { db, stage_a, stage_b, stage_c } = setup();
    db.prepare('UPDATE stage SET next_id = ? WHERE id = ?').run(stage_c, stage_a);
    const codes = verify_links(db).lists.flatMap((l) => l.issues.map((i) => i.code));
    assert.ok(codes.includes('duplicate_next'));
    assert.ok(codes.includes('broken_link'));
    assert.ok(stage_b > 0);
  });

  it('detects dangling pointers', () => {
    const { db, stage_c } = setup();
    db.exec('PRAGMA foreign_keys = OFF');
    db.prepare('UPDATE stage SET next_id = 9999 WHERE id = ?').run(stage_c);
    const codes = verify_links(db).lists.flatMap((l) => l.issues.map((i) => i.code));
    assert.ok(codes.includes('dangling_next'));
  });

  it('detects multiple heads and broken back links', () => {
    const { db, stage_b } = setup();
    db.prepare('UPDATE stage SET prev_id = NULL WHERE id = ?').run(stage_b);
    const codes = verify_links(db).lists.flatMap((l) => l.issues.map((i) => i.code));
    assert.ok(codes.includes('multiple_heads'));
    assert.ok(codes.includes('broken_link'));
  });

  it('detects unreachable nodes after the chain is cut', () => {
    const { db, stage_a, stage_c } = setup();
    db.prepare('UPDATE stage SET next_id = NULL WHERE id = ?').run(stage_a);
    db.prepare('UPDATE stage SET prev_id = NULL WHERE id = ?').run(stage_c);
    const codes = verify_links(db).lists.flatMap((l) => l.issues.map((i) => i.code));
    assert.ok(codes.includes('unreachable'));
    assert.ok(codes.includes('multiple_tails'));
  });

  it('makes list calls fail loudly on a corrupt list', () => {
    const { db, category, stage_b } = setup();
    db.prepare('UPDATE stage SET prev_id = NULL WHERE id = ?').run(stage_b);
    assert.throws(() => to_array(db, 'stage', category), { code: 'list_corrupt' });
  });
});
