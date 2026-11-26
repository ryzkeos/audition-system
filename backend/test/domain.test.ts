import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import type { AuthUser } from '../src/auth/sessions';
import type { Db } from '../src/db';
import { to_array, verify_links } from '../src/linked_list';
import { detect_type, media_file, save_upload } from '../src/uploads';
import * as ap from '../src/services/applicants';
import { list_audit } from '../src/services/audit_view';
import { add_note, list_messages, list_notes, send_message } from '../src/services/collab';
import { applicants_csv, to_csv } from '../src/services/csv';
import * as ev from '../src/services/events';
import {
  list_notifications,
  mark_all_read,
  mark_read,
  unread_count,
} from '../src/services/notifications';
import { overview } from '../src/services/overview';
import * as st from '../src/services/stages';
import { ids, make_db, make_user } from './helpers';

function make_admin(db: Db, email = 'admin@test.local'): AuthUser {
  const id = make_user(db, email);
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(id);
  return { id, email, role: 'admin' };
}

function make_member(db: Db, email: string): AuthUser {
  return { id: make_user(db, email), email, role: 'user' };
}

function setup(stage_defs: Array<[string, number, number]> = [['round a', 2, 80], ['round b', 1, 90]]) {
  const db = make_db();
  const admin = make_admin(db);
  const event = ev.create_event(db, admin.id, { name: 'event', open_date: null, close_date: null });
  ev.set_event_open(db, admin.id, event.id, true);
  const category = ev.create_category(db, admin.id, event.id, 'singing');
  const stages = stage_defs.map(([name, quota, pass_score]) =>
    st.create_stage(db, admin.id, category.id, { name, quota, pass_score }),
  );
  const board = st.board(db, category.id);
  return { db, admin, event, category, board, stage_a: board[0]!.id, stage_b: board[1]?.id ?? 0, stages };
}

function apply_as(db: Db, user: AuthUser, category_id: number, name = 'sam') {
  return ap.apply(db, user.id, { category_id, name, talent: 'singing', media_url: null });
}

describe('events and categories', () => {
  it('opens, closes and checks the date window', () => {
    const db = make_db();
    const admin = make_admin(db);
    const event = ev.create_event(db, admin.id, {
      name: 'e',
      open_date: '2026-01-01',
      close_date: '2026-01-31',
    });
    assert.equal(ev.is_event_open(event, new Date('2026-01-10T00:00:00Z')), false);
    ev.set_event_open(db, admin.id, event.id, true);
    const open = ev.get_event(db, event.id);
    assert.equal(ev.is_event_open(open, new Date('2026-01-10T00:00:00Z')), true);
    assert.equal(ev.is_event_open(open, new Date('2026-02-01T00:00:00Z')), false);
    assert.equal(ev.is_event_open(open, new Date('2025-12-31T00:00:00Z')), false);
    ev.set_event_open(db, admin.id, event.id, false);
    assert.equal(ev.is_event_open(ev.get_event(db, event.id), new Date('2026-01-10T00:00:00Z')), false);
  });

  it('rejects a close date before the open date', () => {
    const db = make_db();
    const admin = make_admin(db);
    assert.throws(
      () => ev.create_event(db, admin.id, { name: 'e', open_date: '2026-02-01', close_date: '2026-01-01' }),
      { code: 'validation_error' },
    );
  });

  it('updates an event and lists only open ones for users', () => {
    const { db, admin, event } = setup();
    const updated = ev.update_event(db, admin.id, event.id, { name: 'renamed' });
    assert.equal(updated.name, 'renamed');
    assert.equal(ev.list_open_events(db).length, 1);
    ev.set_event_open(db, admin.id, event.id, false);
    assert.equal(ev.list_open_events(db).length, 0);
  });
});

describe('stages', () => {
  it('creates stages in order and reports quota and full', () => {
    const { db, category, board } = setup();
    assert.deepEqual(
      board.map((s) => [s.name, s.position, s.quota, s.full]),
      [
        ['round a', 1, 2, false],
        ['round b', 2, 1, false],
      ],
    );
    assert.equal(st.board(db, category.id).length, 2);
  });

  it('updates, reorders and deletes empty stages', () => {
    const { db, admin, category, stage_a, stage_b } = setup();
    st.update_stage(db, admin.id, stage_a, { quota: 5, pass_score: 70 });
    const reordered = st.reorder_stage(db, admin.id, stage_b, 1);
    assert.deepEqual(ids(reordered), [stage_b, stage_a]);
    assert.equal(reordered[1]?.quota, 5);
    const after_delete = st.delete_stage(db, admin.id, stage_b);
    assert.deepEqual(ids(after_delete), [stage_a]);
    assert.ok(verify_links(db).ok);
    assert.equal(to_array(db, 'stage', category.id).length, 1);
  });

  it('refuses to delete a stage that still has applicants', () => {
    const { db, admin, category, stage_a } = setup();
    apply_as(db, make_member(db, 'u@test.local'), category.id);
    assert.throws(() => st.delete_stage(db, admin.id, stage_a), { code: 'stage_not_empty' });
  });

  it('marks a stage full when approved reaches quota', () => {
    const { db, admin, category, stage_a } = setup([['only', 1, 50]]);
    const user = make_member(db, 'u@test.local');
    const app = apply_as(db, user, category.id);
    ap.approve(db, admin.id, app.id);
    const board = st.board(db, category.id);
    assert.equal(board[0]?.full, true);
    assert.equal(board[0]?.counts.approved, 1);
    assert.equal(stage_a, board[0]?.id);
  });
});

describe('apply and withdraw', () => {
  it('places the applicant at the tail of the first stage and notifies admins', () => {
    const { db, admin, category, stage_a } = setup();
    const first = apply_as(db, make_member(db, 'a@test.local'), category.id, 'first');
    const second = apply_as(db, make_member(db, 'b@test.local'), category.id, 'second');
    assert.equal(first.stage_id, stage_a);
    assert.deepEqual(
      to_array(db, 'applicant', stage_a).map((r) => r.name),
      ['first', 'second'],
    );
    assert.equal(unread_count(db, admin.id), 2);
    assert.equal(second.status, 'pending');
  });

  it('blocks closed events, duplicates and categories without stages', () => {
    const { db, admin, event, category } = setup();
    const user = make_member(db, 'u@test.local');
    apply_as(db, user, category.id);
    assert.throws(() => apply_as(db, user, category.id), { code: 'already_applied' });
    const empty = ev.create_category(db, admin.id, event.id, 'dance');
    assert.throws(() => apply_as(db, user, empty.id), { code: 'category_not_ready' });
    ev.set_event_open(db, admin.id, event.id, false);
    assert.throws(() => apply_as(db, make_member(db, 'v@test.local'), category.id), {
      code: 'event_closed',
    });
  });

  it('lets a withdrawn or rejected user apply again and keeps history', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'u@test.local');
    const first = apply_as(db, user, category.id);
    ap.withdraw(db, user.id, first.id);
    const second = apply_as(db, user, category.id, 'again');
    ap.reject(db, admin.id, second.id, 'not ready');
    const third = apply_as(db, user, category.id, 'third');
    assert.notEqual(third.id, second.id);
    assert.equal(ap.user_applications(db, user.id).length, 3);
    assert.ok(verify_links(db).ok);
  });

  it('only lets the owner withdraw an active application', () => {
    const { db, category } = setup();
    const owner = make_member(db, 'o@test.local');
    const other = make_member(db, 'x@test.local');
    const app = apply_as(db, owner, category.id);
    assert.throws(() => ap.withdraw(db, other.id, app.id), { code: 'not_found' });
    ap.withdraw(db, owner.id, app.id);
    assert.throws(() => ap.withdraw(db, owner.id, app.id), { code: 'cannot_withdraw' });
  });

  it('never exposes admin only fields to users', () => {
    const { db, category } = setup();
    const user = make_member(db, 'u@test.local');
    apply_as(db, user, category.id);
    const keys = Object.keys(ap.user_applications(db, user.id)[0] ?? {});
    assert.ok(!keys.includes('is_flagged'));
    assert.ok(!keys.includes('user_id'));
    assert.ok(!keys.includes('notes'));
  });

  it('validates apply input and media urls', () => {
    assert.throws(() => ap.parse_apply_input({ category_id: 1, name: '', talent: 'x' }), {
      code: 'validation_error',
    });
    assert.throws(
      () => ap.parse_apply_input({ category_id: 1, name: 'a', talent: 'b', reason: 'c', media_url: 'http://evil.test/x.png' }),
      { code: 'validation_error' },
    );
    const ok = ap.parse_apply_input({
      category_id: 1,
      name: 'a',
      talent: 'b',
      reason: 'because',
      media_url: `/api/media/${'a'.repeat(32)}.png`,
    });
    assert.equal(ok.media_url, `/api/media/${'a'.repeat(32)}.png`);
    assert.equal(ok.reason, 'because');
    assert.throws(() => ap.parse_apply_input({ category_id: 1, name: 'a', talent: 'b' }), { code: 'validation_error' });
  });
});

function ready_to_score(db: Db, admin_id: number, id: number, slot = '2020-01-01T10:00') {
  ap.approve(db, admin_id, id);
  ap.set_slot(db, admin_id, id, slot);
}

describe('scoring and advancing', () => {
  it('requires approval, a slot and a reached date before scoring', () => {
    const { db, admin, category } = setup([['only', 5, 80]]);
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id);
    assert.throws(() => ap.set_score(db, admin.id, a.id, 90), { code: 'not_approved' });
    ap.approve(db, admin.id, a.id);
    assert.throws(() => ap.set_score(db, admin.id, a.id, 90), { code: 'no_slot' });
    ap.set_slot(db, admin.id, a.id, '2999-01-01T10:00');
    assert.throws(() => ap.set_score(db, admin.id, a.id, 90), { code: 'slot_not_reached' });
    ap.set_slot(db, admin.id, a.id, '2020-01-01T10:00');
    assert.equal(ap.set_score(db, admin.id, a.id, 90).applicant.score, 90);
  });

  it('never approves by score alone', () => {
    const { db, admin, category } = setup([['only', 5, 10]]);
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id);
    ap.reject(db, admin.id, a.id, 'no');
    assert.throws(() => ap.set_score(db, admin.id, a.id, 99), { code: 'not_approved' });
    const user2 = make_member(db, 'b@test.local');
    const b = apply_as(db, user2, category.id);
    ap.withdraw(db, user2.id, b.id);
    assert.throws(() => ap.set_score(db, admin.id, b.id, 50), { code: 'withdrawn' });
  });

  it('advances to the next stage only when the score meets the pass score', () => {
    const { db, admin, category } = setup([
      ['first', 5, 80],
      ['second', 5, 70],
    ]);
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id);
    assert.throws(() => ap.advance(db, admin.id, a.id), { code: 'not_approved' });
    ready_to_score(db, admin.id, a.id);
    assert.throws(() => ap.advance(db, admin.id, a.id), { code: 'not_scored' });
    ap.set_score(db, admin.id, a.id, 79);
    assert.throws(() => ap.advance(db, admin.id, a.id), { code: 'below_pass_score' });
    ap.set_score(db, admin.id, a.id, 80);
    const moved = ap.advance(db, admin.id, a.id);
    assert.equal(moved.stage_name, 'second');
    assert.deepEqual([moved.status, moved.score, moved.audition_slot], ['pending', null, null]);
    ready_to_score(db, admin.id, a.id);
    ap.set_score(db, admin.id, a.id, 95);
    assert.throws(() => ap.advance(db, admin.id, a.id), { code: 'last_stage' });
  });

  it('shows the score to the user once entered', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    assert.equal(ap.user_applications(db, user.id)[0]?.score, null);
    ready_to_score(db, admin.id, app.id);
    ap.set_score(db, admin.id, app.id, 42);
    assert.equal(ap.user_applications(db, user.id)[0]?.score, 42);
  });
});

describe('approve, reject and call back', () => {
  it('requires a reason via parse and stores it', () => {
    const { db, admin, category } = setup();
    const app = apply_as(db, make_member(db, 'a@test.local'), category.id);
    const rejected = ap.reject(db, admin.id, app.id, 'out of tune');
    assert.equal(rejected.status, 'rejected');
    assert.equal(rejected.reject_reason, 'out of tune');
    assert.throws(() => ap.reject(db, admin.id, app.id, 'again'), { code: 'already_rejected' });
  });

  it('calls back to pending at the tail of the same stage', () => {
    const { db, admin, category, stage_a } = setup();
    const first = apply_as(db, make_member(db, 'a@test.local'), category.id, 'first');
    apply_as(db, make_member(db, 'b@test.local'), category.id, 'second');
    ap.reject(db, admin.id, first.id, 'no');
    const back = ap.call_back(db, admin.id, first.id);
    assert.equal(back.status, 'pending');
    assert.equal(back.reject_reason, null);
    assert.deepEqual(
      to_array(db, 'applicant', stage_a).map((r) => r.name),
      ['second', 'first'],
    );
    assert.throws(() => ap.call_back(db, admin.id, first.id), { code: 'not_rejected' });
    assert.ok(verify_links(db).ok);
  });

  it('refuses call back when the user has a new active application', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const old = apply_as(db, user, category.id);
    ap.reject(db, admin.id, old.id, 'no');
    apply_as(db, user, category.id, 'new');
    assert.throws(() => ap.call_back(db, admin.id, old.id), { code: 'user_has_active_application' });
  });

  it('notifies the user about decisions', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    ap.approve(db, admin.id, app.id);
    assert.equal(unread_count(db, user.id), 1);
  });
});

describe('move, reorder, flag, slot', () => {
  it('moves to the tail of another stage and logs from and to', () => {
    const { db, admin, category, stage_a, stage_b } = setup();
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id, 'a');
    const b = apply_as(db, make_member(db, 'b@test.local'), category.id, 'b');
    ap.move_applicant(db, admin.id, a.id, stage_b);
    assert.deepEqual(
      to_array(db, 'applicant', stage_a).map((r) => r.id),
      [b.id],
    );
    ap.move_applicant(db, admin.id, b.id, stage_b);
    assert.deepEqual(
      to_array(db, 'applicant', stage_b).map((r) => r.id),
      [a.id, b.id],
    );
    const log = list_audit(db, { action: 'applicant.move' }, { page: 1, page_size: 10, offset: 0 });
    assert.equal(log.items[0]?.from_stage_id, stage_a);
    assert.equal(log.items[0]?.to_stage_id, stage_b);
    assert.throws(() => ap.move_applicant(db, admin.id, a.id, stage_b), { code: 'same_stage' });
    assert.ok(verify_links(db).ok);
  });

  it('moves across categories and updates the category', () => {
    const { db, admin, event, category } = setup();
    const other = ev.create_category(db, admin.id, event.id, 'dance');
    const other_board = st.create_stage(db, admin.id, other.id, { name: 'd1', quota: 1, pass_score: 50 });
    const app = apply_as(db, make_member(db, 'a@test.local'), category.id);
    const moved = ap.move_applicant(db, admin.id, app.id, other_board[0]!.id);
    assert.equal(moved.category_id, other.id);
    assert.equal(moved.category_name, 'dance');
  });

  it('reorders within a stage', () => {
    const { db, admin, category, stage_a } = setup();
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id, 'a');
    const b = apply_as(db, make_member(db, 'b@test.local'), category.id, 'b');
    const c = apply_as(db, make_member(db, 'c@test.local'), category.id, 'c');
    ap.reorder_applicant(db, admin.id, c.id, 1);
    assert.deepEqual(
      to_array(db, 'applicant', stage_a).map((r) => r.id),
      [c.id, a.id, b.id],
    );
    assert.throws(() => ap.reorder_applicant(db, admin.id, a.id, 9), { code: 'invalid_position' });
    assert.ok(verify_links(db).ok);
  });

  it('flags, unflags and schedules a slot with a notification', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    assert.equal(ap.set_flag(db, admin.id, app.id, true).is_flagged, 1);
    assert.equal(ap.set_flag(db, admin.id, app.id, false).is_flagged, 0);
    const slotted = ap.set_slot(db, admin.id, app.id, '2026-12-01T10:30');
    assert.equal(slotted.audition_slot, '2026-12-01T10:30');
    assert.equal(ap.user_applications(db, user.id)[0]?.audition_slot, '2026-12-01T10:30');
    assert.equal(unread_count(db, user.id), 1);
    assert.equal(ap.set_slot(db, admin.id, app.id, null).audition_slot, null);
  });
});

describe('bulk actions', () => {
  it('applies one action to many applicants', () => {
    const { db, admin, category } = setup();
    const made = ['a', 'b', 'c'].map((n) => apply_as(db, make_member(db, `${n}@test.local`), category.id, n));
    const input = ap.parse_bulk_input({ ids: made.map((m) => m.id), action: 'flag', flagged: true });
    assert.equal(ap.bulk_action(db, admin.id, input).processed, 3);
    assert.ok(made.every((m) => ap.admin_applicant(db, m.id).is_flagged === 1));
  });

  it('rolls everything back when one item fails', () => {
    const { db, admin, category } = setup();
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id, 'a');
    const b = apply_as(db, make_member(db, 'b@test.local'), category.id, 'b');
    ap.approve(db, admin.id, b.id);
    const input = ap.parse_bulk_input({ ids: [a.id, b.id], action: 'approve' });
    assert.throws(() => ap.bulk_action(db, admin.id, input), { code: 'already_approved' });
    assert.equal(ap.admin_applicant(db, a.id).status, 'pending');
  });

  it('rejects bad bulk input', () => {
    assert.throws(() => ap.parse_bulk_input({ ids: [], action: 'approve' }), { code: 'validation_error' });
    assert.throws(() => ap.parse_bulk_input({ ids: [1], action: 'reject' }), { code: 'validation_error' });
    assert.throws(() => ap.parse_bulk_input({ ids: [1], action: 'delete' }), { code: 'validation_error' });
  });

  it('moves many applicants to the tail of a stage in order', () => {
    const { db, admin, category, stage_b } = setup();
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id, 'a');
    const b = apply_as(db, make_member(db, 'b@test.local'), category.id, 'b');
    const input = ap.parse_bulk_input({ ids: [b.id, a.id], action: 'move', target_stage_id: stage_b });
    ap.bulk_action(db, admin.id, input);
    assert.deepEqual(
      to_array(db, 'applicant', stage_b).map((r) => r.id),
      [b.id, a.id],
    );
  });
});

describe('listing, search, sort and pagination', () => {
  function seed_many() {
    const ctx = setup();
    const names = ['ana', 'ben', 'cara', 'dan', 'eve'];
    const apps = names.map((n, i) =>
      apply_as(ctx.db, make_member(ctx.db, `${n}@test.local`), ctx.category.id, n === 'cara' ? '50%_cara' : n),
    );
    ready_to_score(ctx.db, ctx.admin.id, apps[1]!.id);
    ap.set_score(ctx.db, ctx.admin.id, apps[1]!.id, 60);
    ready_to_score(ctx.db, ctx.admin.id, apps[0]!.id);
    ap.set_score(ctx.db, ctx.admin.id, apps[0]!.id, 90);
    ap.reject(ctx.db, ctx.admin.id, apps[3]!.id, 'no');
    ap.set_flag(ctx.db, ctx.admin.id, apps[4]!.id, true);
    return { ...ctx, apps };
  }

  it('filters by status, flag and category', () => {
    const { db } = seed_many();
    const run = (q: Record<string, unknown>) => ap.list_applicants(db, ap.parse_list_query(q), null).items;
    assert.equal(run({ status: 'rejected' }).length, 1);
    assert.equal(run({ flagged: 'true' }).length, 1);
    assert.equal(run({ status: 'approved' }).length, 2);
    assert.equal(run({}).length, 5);
  });

  it('treats search wildcards literally', () => {
    const { db } = seed_many();
    const run = (q: string) => ap.list_applicants(db, ap.parse_list_query({ q }), null).items;
    assert.equal(run('50%_').length, 1);
    assert.equal(run('%').length, 1);
    assert.equal(run('ben@test').length, 1);
  });

  it('sorts by score with empty scores last', () => {
    const { db } = seed_many();
    const items = ap.list_applicants(db, ap.parse_list_query({ sort: 'score', dir: 'desc' }), null).items;
    assert.deepEqual(
      items.map((i) => i.score),
      [90, 60, null, null, null],
    );
  });

  it('paginates and reports the total', () => {
    const { db } = seed_many();
    const page = ap.list_applicants(
      db,
      ap.parse_list_query({ sort: 'name', dir: 'asc' }),
      { page: 2, page_size: 2, offset: 2 },
    );
    assert.equal(page.total, 5);
    assert.equal(page.items.length, 2);
    assert.throws(() => ap.parse_list_query({ sort: 'password_hash' }), { code: 'validation_error' });
  });

  it('keeps chain positions when a stage list is filtered and paged', () => {
    const { db, stage_a } = seed_many();
    const result = ap.stage_applicants(db, stage_a, { status: 'pending' }, { page: 1, page_size: 2, offset: 0 });
    assert.equal(result.total, 2);
    assert.deepEqual(
      result.items.map((c) => c.position),
      [3, 5],
    );
    assert.throws(() => ap.stage_applicants(db, 999, {}, { page: 1, page_size: 5, offset: 0 }), {
      code: 'not_found',
    });
  });
});

describe('notes and messages', () => {
  it('keeps notes private to admins and out of user data', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    add_note(db, admin.id, app.id, 'strong voice');
    assert.equal(list_notes(db, app.id).length, 1);
    assert.ok(!JSON.stringify(ap.user_applications(db, user.id)).includes('strong voice'));
  });

  it('delivers messages both ways with notifications and access checks', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const stranger = make_member(db, 'x@test.local');
    const app = apply_as(db, user, category.id);
    send_message(db, admin, app.id, 'please bring sheet music');
    assert.equal(unread_count(db, user.id), 1);
    const thread = send_message(db, user, app.id, 'will do');
    assert.deepEqual(
      thread.map((m) => m.sender_role),
      ['admin', 'user'],
    );
    assert.throws(() => list_messages(db, stranger, app.id), { code: 'not_found' });
    assert.throws(() => send_message(db, stranger, app.id, 'hi'), { code: 'not_found' });
    assert.ok(unread_count(db, admin.id) >= 2);
  });
});

describe('notifications', () => {
  it('lists, marks one and marks all as read, only for the owner', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    ap.approve(db, admin.id, app.id);
    ap.set_slot(db, admin.id, app.id, '2026-12-01T09:00');
    const page = list_notifications(db, user.id, { page: 1, page_size: 10, offset: 0 }, true);
    assert.equal(page.total, 2);
    const first = page.items[0];
    assert.ok(first);
    assert.throws(() => mark_read(db, admin.id, first.id), { code: 'not_found' });
    mark_read(db, user.id, first.id);
    assert.equal(unread_count(db, user.id), 1);
    assert.equal(mark_all_read(db, user.id), 1);
    assert.equal(unread_count(db, user.id), 0);
  });
});

describe('overview and csv', () => {
  it('counts per category and stage with quota progress', () => {
    const { db, admin, category, stage_a } = setup([['a', 2, 50]]);
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id);
    const b = apply_as(db, make_member(db, 'b@test.local'), category.id);
    apply_as(db, make_member(db, 'c@test.local'), category.id);
    ap.approve(db, admin.id, a.id);
    ap.reject(db, admin.id, b.id, 'no');
    const data = overview(db);
    assert.deepEqual(
      [data.totals.total, data.totals.pending, data.totals.approved, data.totals.rejected],
      [3, 1, 1, 1],
    );
    const stage = data.by_stage.find((s) => s.stage_id === stage_a);
    assert.equal(stage?.progress_pct, 50);
    assert.equal(stage?.full, false);
    assert.equal(data.by_category[0]?.counts.total, 3);
  });

  it('escapes csv cells and neutralizes formulas', () => {
    const text = to_csv(['a', 'b'], [{ a: 'x,y', b: '=SUM(1)' }, { a: 'say "hi"', b: null }]);
    assert.equal(text, `a,b\r\n"x,y",'=SUM(1)\r\n"say ""hi""",\r\n`);
  });

  it('exports applicants with the filters applied', () => {
    const { db, admin, category } = setup();
    const a = apply_as(db, make_member(db, 'a@test.local'), category.id, 'ana');
    apply_as(db, make_member(db, 'b@test.local'), category.id, 'ben');
    ap.reject(db, admin.id, a.id, 'no');
    const text = applicants_csv(db, ap.parse_list_query({ status: 'rejected' }));
    const lines = text.trim().split('\r\n');
    assert.equal(lines.length, 2);
    assert.ok(lines[1]?.includes('ana'));
  });
});

describe('audit log', () => {
  it('records every domain action with the actor', () => {
    const { db, admin, category } = setup();
    const user = make_member(db, 'a@test.local');
    const app = apply_as(db, user, category.id);
    ap.set_flag(db, admin.id, app.id, true);
    const log = list_audit(db, { applicant_id: app.id }, { page: 1, page_size: 50, offset: 0 });
    assert.deepEqual(
      log.items.map((r) => r.action).reverse(),
      ['applicant.apply', 'applicant.flag'],
    );
    const by_admin = list_audit(db, { actor_id: admin.id }, { page: 1, page_size: 100, offset: 0 });
    assert.ok(by_admin.items.every((r) => r.actor_email === admin.email));
  });
});

describe('uploads', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);

  it('detects supported types by content', () => {
    assert.equal(detect_type(png)?.ext, 'png');
    assert.equal(detect_type(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]))?.ext, 'jpg');
    assert.equal(detect_type(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))?.ext, undefined);
    assert.equal(detect_type(Buffer.from('MZ executable bytes here')), null);
  });

  it('saves with a random name and rejects a mismatched declared type', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'uploads-'));
    const url = save_upload(png, dir, 'image/png');
    assert.ok(url && /^\/api\/media\/[a-f0-9]{32}\.png$/.test(url));
    const name = url.split('/').pop() ?? '';
    assert.deepEqual(readFileSync(path.join(dir, name)), png);
    assert.equal(save_upload(png, dir, 'image/jpeg'), null);
    assert.equal(media_file(dir, name)?.mime, 'image/png');
  });

  it('refuses path tricks when serving', () => {
    assert.equal(media_file('/tmp', '../etc/passwd'), null);
    assert.equal(media_file('/tmp', `${'a'.repeat(32)}.svg`), null);
    assert.equal(media_file('/tmp', `${'a'.repeat(31)}.png`), null);
  });
});
