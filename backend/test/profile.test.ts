import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hash_password } from '../src/auth/password';
import * as ev from '../src/services/events';
import * as pr from '../src/services/profile';
import { make_db, make_user } from './helpers';

describe('public events', () => {
  it('lists active events with their status and hides closed ones', () => {
    const db = make_db();
    const admin = make_user(db, 'admin@test.local');
    const now = new Date(2026, 5, 15, 12, 0, 0);
    const open = ev.create_event(db, admin, { name: 'open', open_date: '2026-06-01', close_date: '2026-06-30' });
    const soon = ev.create_event(db, admin, { name: 'soon', open_date: '2026-07-01', close_date: null });
    const past = ev.create_event(db, admin, { name: 'past', open_date: '2026-01-01', close_date: '2026-02-01' });
    const hidden = ev.create_event(db, admin, { name: 'hidden', open_date: null, close_date: null });
    for (const e of [open, soon, past]) ev.set_event_open(db, admin, e.id, true);
    const listed = ev.list_public_events(db, now);
    assert.deepEqual(
      listed.map((e) => [e.name, e.status]),
      [
        ['open', 'open'],
        ['soon', 'upcoming'],
        ['past', 'ended'],
      ],
    );
    assert.ok(!listed.some((e) => e.id === hidden.id));
  });

  it('uses the local calendar day for the window', () => {
    const now = new Date(2026, 5, 15, 0, 30, 0);
    assert.equal(ev.event_status({ open_date: '2026-06-15', close_date: '2026-06-15' }, now), 'open');
  });
});

describe('profile', () => {
  it('updates name, phone and email and rejects a taken email', () => {
    const db = make_db();
    const id = make_user(db, 'a@test.local');
    make_user(db, 'b@test.local');
    const input = pr.parse_profile_input({ email: 'New@Test.local', full_name: ' Ana Reyes ', phone: '+63 912 345 6789' });
    const saved = pr.update_profile(db, id, input);
    assert.deepEqual([saved.email, saved.full_name, saved.phone], ['new@test.local', 'Ana Reyes', '+63 912 345 6789']);
    assert.throws(
      () => pr.update_profile(db, id, pr.parse_profile_input({ email: 'b@test.local' })),
      { code: 'email_taken' },
    );
  });

  it('treats empty optional fields as unset and validates the phone', () => {
    const input = pr.parse_profile_input({ email: 'a@test.local', full_name: '', phone: '' });
    assert.deepEqual([input.full_name, input.phone], [null, null]);
    assert.throws(() => pr.parse_profile_input({ email: 'a@test.local', phone: 'abc' }), { code: 'validation_error' });
  });

  it('changes the password only with the current one', async () => {
    const db = make_db();
    const id = make_user(db, 'a@test.local');
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(await hash_password('old password 1'), id);
    await assert.rejects(() => pr.change_own_password(db, id, 'wrong', 'new password 1'), { code: 'validation_error' });
    await pr.change_own_password(db, id, 'old password 1', 'new password 1');
    await assert.rejects(() => pr.change_own_password(db, id, 'old password 1', 'another one 1'), { code: 'validation_error' });
  });
});

describe('applicant event filter', () => {
  it('filters by event and returns the event name', async () => {
    const { make_category, make_stage } = await import('./helpers');
    const ap = await import('../src/services/applicants');
    const db = make_db();
    const user = make_user(db, 'u@test.local');
    const category = make_category(db, 'singing');
    make_stage(db, category, 'round a');
    db.prepare('UPDATE audition_event SET is_active = 1').run();
    const created = ap.apply(db, user, { category_id: category, name: 'Ana', talent: 'singing', media_url: null });
    assert.equal(created.event_name, 'event');
    const event_id = (db.prepare('SELECT event_id FROM talent_category WHERE id = ?').get(category) as unknown as { event_id: number }).event_id;
    const hit = ap.list_applicants(db, ap.parse_list_query({ event_id: String(event_id) }), null);
    const miss = ap.list_applicants(db, ap.parse_list_query({ event_id: String(event_id + 1) }), null);
    assert.deepEqual([hit.total, miss.total, hit.items[0]?.event_name], [1, 0, 'event']);
  });
});

describe('event description and signup details', () => {
  it('stores and clears an event description', () => {
    const db = make_db();
    const admin = make_user(db, 'admin@test.local');
    const e = ev.create_event(db, admin, { name: 'x', open_date: null, close_date: null, description: 'hello' });
    assert.equal(e.description, 'hello');
    assert.equal(ev.update_event(db, admin, e.id, { description: null }).description, null);
    assert.equal(ev.update_event(db, admin, e.id, { name: 'y' }).description, null);
  });

  it('requires every signup detail and matching passwords', () => {
    const base = {
      email: 'a@test.local',
      password: 'password123',
      confirm_password: 'password123',
      full_name: 'Ana Reyes',
      birthdate: '2000-05-20',
      gender: 'female',
    };
    const ok = pr.parse_signup_input(base);
    assert.equal(ok.details.full_name, 'Ana Reyes');
    assert.equal(ok.details.phone, null);
    for (const [key, value] of [
      ['confirm_password', 'different1'],
      ['full_name', ''],
      ['birthdate', '2999-01-01'],
      ['birthdate', 'nope'],
      ['gender', 'robot'],
    ]) {
      assert.throws(() => pr.parse_signup_input({ ...base, [key]: value }), { code: 'validation_error', details: { field: key } });
    }
  });

  it('saves signup details and reports an age', async () => {
    const db = make_db();
    const { signup } = await import('../src/auth/service');
    const user = await signup(db, 'a@test.local', 'password123', {
      full_name: 'Ana Reyes',
      phone: null,
      birthdate: '2000-05-20',
      gender: 'female',
    });
    const profile = pr.get_profile(db, user.id);
    assert.equal(profile.gender, 'female');
    assert.equal(profile.birthdate, '2000-05-20');
    assert.equal(profile.age, pr.age_on('2000-05-20'));
  });

  it('counts the age before and after the birthday', () => {
    assert.equal(pr.age_on('2000-06-15', new Date(2026, 5, 14)), 25);
    assert.equal(pr.age_on('2000-06-15', new Date(2026, 5, 15)), 26);
  });
});

describe('profile picture', () => {
  it('accepts image urls only and can be removed', () => {
    const db = make_db();
    const user = make_user(db, 'a@test.local');
    const url = `/api/media/${'a'.repeat(32)}.png`;
    assert.equal(pr.parse_avatar_input({ avatar_url: url }), url);
    assert.equal(pr.parse_avatar_input({ avatar_url: null }), null);
    assert.throws(() => pr.parse_avatar_input({ avatar_url: `/api/media/${'a'.repeat(32)}.mp4` }), {
      code: 'validation_error',
    });
    assert.throws(() => pr.parse_avatar_input({ avatar_url: 'https://x.test/a.png' }), { code: 'validation_error' });
    assert.equal(pr.set_avatar(db, user, url).avatar_url, url);
    assert.equal(pr.set_avatar(db, user, null).avatar_url, null);
  });
});
