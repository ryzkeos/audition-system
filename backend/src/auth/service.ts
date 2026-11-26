import { write_audit } from '../audit';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';
import { hash_password, verify_password } from './password';
import type { SignupDetails } from '../services/profile';
import type { AuthUser, Role } from './sessions';

interface UserRow {
  id: number;
  email: string;
  password_hash: string;
  role: Role;
  full_name: string | null;
}

const DUMMY_HASH_PROMISE = hash_password('not-a-real-password');

export async function signup(
  db: Db,
  email: string,
  password: string,
  details?: SignupDetails,
): Promise<AuthUser> {
  const hash = await hash_password(password);
  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new AppError(409, 'email_taken', 'an account with this email already exists');
    const result = db
      .prepare(
        "INSERT INTO users (email, password_hash, role, full_name, phone, birthdate, gender) VALUES (?, ?, 'user', ?, ?, ?, ?)",
      )
      .run(
        email,
        hash,
        details?.full_name ?? null,
        details?.phone ?? null,
        details?.birthdate ?? null,
        details?.gender ?? null,
      );
    const id = Number(result.lastInsertRowid);
    write_audit(db, { actor_id: id, action: 'user.signup' });
    return { id, email, role: 'user' as Role, full_name: details?.full_name ?? null, avatar_url: null };
  });
}

export async function login(db: Db, email: string, password: string): Promise<AuthUser> {
  const row = db
    .prepare('SELECT id, email, password_hash, role, full_name, avatar_url FROM users WHERE email = ?')
    .get(email) as unknown as UserRow | undefined;
  const ok = row
    ? await verify_password(password, row.password_hash)
    : (await verify_password(password, await DUMMY_HASH_PROMISE), false);
  if (!row || !ok) {
    throw new AppError(401, 'invalid_credentials', 'email or password is incorrect');
  }
  write_audit(db, { actor_id: row.id, action: 'auth.login' });
  return { id: row.id, email: row.email, role: row.role, full_name: row.full_name, avatar_url: row.avatar_url ?? null };
}

export function record_logout(db: Db, user_id: number): void {
  write_audit(db, { actor_id: user_id, action: 'auth.logout' });
}

export function list_users(db: Db): Array<AuthUser & { created_at: string }> {
  return db
    .prepare('SELECT id, email, role, full_name, avatar_url, created_at FROM users ORDER BY id')
    .all() as unknown as Array<AuthUser & { created_at: string }>;
}

export function promote_user(db: Db, actor_id: number, user_id: number): AuthUser {
  return transaction(db, () => {
    const user = db.prepare('SELECT id, email, role, full_name, avatar_url FROM users WHERE id = ?').get(user_id) as
      | unknown as AuthUser
      | undefined;
    if (!user) throw not_found('user');
    if (user.role === 'admin') {
      throw new AppError(409, 'already_admin', 'this user is already an admin');
    }
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(user_id);
    write_audit(db, { actor_id, action: `user.promote:${user_id}` });
    return { ...user, role: 'admin' as Role };
  });
}

export async function change_password(db: Db, user_id: number, password: string): Promise<void> {
  const hash = await hash_password(password);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user_id);
}
