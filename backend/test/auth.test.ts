import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hash_password, verify_password } from '../src/auth/password';
import { list_users, login, promote_user, signup } from '../src/auth/service';
import {
  create_session,
  destroy_session,
  destroy_user_sessions,
  find_session_user,
} from '../src/auth/sessions';
import { read_cookie } from '../src/auth/middleware';
import { run_seed } from '../src/seed';
import { valid_email, valid_password } from '../src/validate';
import { to_array, verify_links } from '../src/linked_list';
import { make_db } from './helpers';

describe('password hashing', () => {
  it('verifies the right password and rejects the wrong one', async () => {
    const hash = await hash_password('correct horse');
    assert.ok(hash.startsWith('scrypt$'));
    assert.equal(await verify_password('correct horse', hash), true);
    assert.equal(await verify_password('wrong horse', hash), false);
  });

  it('uses a fresh salt every time', async () => {
    assert.notEqual(await hash_password('same'), await hash_password('same'));
  });

  it('rejects malformed stored hashes', async () => {
    assert.equal(await verify_password('x', 'plain'), false);
  });
});

describe('signup and login', () => {
  it('creates a user with the user role and logs in', async () => {
    const db = make_db();
    const user = await signup(db, 'a@test.local', 'password123');
    assert.equal(user.role, 'user');
    const again = await login(db, 'a@test.local', 'password123');
    assert.equal(again.id, user.id);
  });

  it('never stores the plain password', async () => {
    const db = make_db();
    await signup(db, 'a@test.local', 'password123');
    const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    assert.ok(!row.password_hash.includes('password123'));
  });

  it('rejects a duplicate email', async () => {
    const db = make_db();
    await signup(db, 'a@test.local', 'password123');
    await assert.rejects(signup(db, 'a@test.local', 'password456'), { code: 'email_taken' });
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const db = make_db();
    await signup(db, 'a@test.local', 'password123');
    await assert.rejects(login(db, 'a@test.local', 'nope nope'), { code: 'invalid_credentials' });
    await assert.rejects(login(db, 'ghost@test.local', 'password123'), {
      code: 'invalid_credentials',
    });
  });

  it('writes audit entries', async () => {
    const db = make_db();
    await signup(db, 'a@test.local', 'password123');
    await login(db, 'a@test.local', 'password123');
    const actions = (db.prepare('SELECT action FROM audit_log ORDER BY id').all() as Array<{
      action: string;
    }>).map((r) => r.action);
    assert.deepEqual(actions, ['user.signup', 'auth.login']);
  });
});

describe('roles', () => {
  it('promotes a user and audits it', async () => {
    const db = make_db();
    const admin = await signup(db, 'boss@test.local', 'password123');
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.id);
    const target = await signup(db, 'b@test.local', 'password123');
    const promoted = promote_user(db, admin.id, target.id);
    assert.equal(promoted.role, 'admin');
    assert.ok(list_users(db).every((u) => u.role === 'admin'));
    const last = db.prepare('SELECT action FROM audit_log ORDER BY id DESC LIMIT 1').get() as {
      action: string;
    };
    assert.equal(last.action, `user.promote:${target.id}`);
  });

  it('rejects promoting a missing user or an existing admin', async () => {
    const db = make_db();
    const admin = await signup(db, 'boss@test.local', 'password123');
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(admin.id);
    assert.throws(() => promote_user(db, admin.id, 999), { code: 'not_found' });
    assert.throws(() => promote_user(db, admin.id, admin.id), { code: 'already_admin' });
  });
});

describe('sessions', () => {
  it('finds a user by token and forgets it after destroy', async () => {
    const db = make_db();
    const user = await signup(db, 'a@test.local', 'password123');
    const { token } = create_session(db, user.id);
    assert.equal(find_session_user(db, token)?.email, 'a@test.local');
    destroy_session(db, token);
    assert.equal(find_session_user(db, token), null);
  });

  it('stores only a hash of the token', async () => {
    const db = make_db();
    const user = await signup(db, 'a@test.local', 'password123');
    const { token } = create_session(db, user.id);
    const row = db.prepare('SELECT id FROM session').get() as { id: string };
    assert.notEqual(row.id, token);
  });

  it('expires sessions', async () => {
    const db = make_db();
    const user = await signup(db, 'a@test.local', 'password123');
    const { token } = create_session(db, user.id);
    db.prepare("UPDATE session SET expires_at = '2000-01-01T00:00:00.000Z'").run();
    assert.equal(find_session_user(db, token), null);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM session').get() as { n: number }).n, 0);
  });

  it('destroys all sessions of a user', async () => {
    const db = make_db();
    const user = await signup(db, 'a@test.local', 'password123');
    const first = create_session(db, user.id);
    const second = create_session(db, user.id);
    destroy_user_sessions(db, user.id);
    assert.equal(find_session_user(db, first.token), null);
    assert.equal(find_session_user(db, second.token), null);
  });

  it('reads cookies safely', () => {
    assert.equal(read_cookie('a=1; audition_sid=abc; b=2', 'audition_sid'), 'abc');
    assert.equal(read_cookie(undefined, 'audition_sid'), undefined);
    assert.equal(read_cookie('audition_sid=%E0%A4%A', 'audition_sid'), undefined);
  });
});

describe('validation', () => {
  it('normalizes and checks email', () => {
    assert.equal(valid_email('  A@Test.LOCAL '), 'a@test.local');
    assert.throws(() => valid_email('nope'), { code: 'validation_error' });
    assert.throws(() => valid_email(42), { code: 'validation_error' });
  });

  it('checks password length', () => {
    assert.throws(() => valid_password('short'), { code: 'validation_error' });
    assert.throws(() => valid_password('x'.repeat(129)), { code: 'validation_error' });
    assert.equal(valid_password('long enough'), 'long enough');
  });
});

describe('seed', () => {
  it('rejects a short admin password', async () => {
    const db = make_db();
    await assert.rejects(run_seed(db, { admin_email: 'a@test.local', admin_password: 'short', admin_name: 'A' }));
  });

  it('creates the first admin once and is safe to rerun', async () => {
    const db = make_db();
    const options = { admin_email: 'root@test.local', admin_password: 'a real password', admin_name: 'Root Admin' };
    assert.equal((await run_seed(db, options)).admin_created, true);
    assert.equal((await run_seed(db, options)).admin_created, false);
    const rows = db.prepare('SELECT role, full_name FROM users').all() as Array<{ role: string; full_name: string }>;
    assert.deepEqual(rows.map((r) => [r.role, r.full_name]), [['admin', 'Root Admin']]);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM audition_event').get() as { n: number }).n, 0);
  });

  it('loads mockup information, can be wiped, and keeps the lists valid', async () => {
    const { seed_mockup } = await import('../src/mockup');
    const { reset_data } = await import('../src/seed');
    const { mkdtempSync, readdirSync } = await import('node:fs');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'seed-'));
    const db = make_db();
    await run_seed(db, { admin_email: 'root@test.local', admin_password: 'a real password', admin_name: 'Root' });
    const loaded = await seed_mockup(db, dir);
    assert.ok(loaded && loaded.events === 3 && loaded.applications > 10);
    assert.equal(await seed_mockup(db, dir), null);
    assert.ok(verify_links(db).ok);
    assert.ok(readdirSync(dir).length > 10);
    const statuses = db.prepare('SELECT DISTINCT status FROM applicant').all() as Array<{ status: string }>;
    assert.deepEqual(statuses.map((r) => r.status).sort(), ['approved', 'pending', 'rejected', 'withdrawn']);
    const wiped = reset_data(db, dir);
    assert.ok(wiped.files > 10);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n, 0);
    assert.equal((db.prepare('SELECT COUNT(*) AS n FROM applicant').get() as { n: number }).n, 0);
    assert.equal(readdirSync(dir).length, 0);
  });
});

describe('cors origins', () => {
  it('allows listed, same host and private network origins only', async () => {
    const { origin_allowed } = await import('../src/auth/middleware');
    assert.equal(origin_allowed('http://localhost:6003', undefined), true);
    assert.equal(origin_allowed('http://192.168.1.20:6003', '10.0.0.5:4003'), true);
    assert.equal(origin_allowed('http://10.0.0.7:6003', undefined), true);
    assert.equal(origin_allowed('http://172.20.1.2:6003', undefined), true);
    assert.equal(origin_allowed('http://my-pc.local:6003', undefined), true);
    assert.equal(origin_allowed('http://203.0.113.9:6003', 'example.com:4003'), false);
    assert.equal(origin_allowed('http://evil.example.com', 'example.org'), false);
    assert.equal(origin_allowed('http://evil.example.com', 'evil.example.com'), true);
    assert.equal(origin_allowed('not a url', undefined), false);
  });
});
