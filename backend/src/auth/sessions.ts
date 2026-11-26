import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config';
import type { Db } from '../db';

export type Role = 'admin' | 'user';

export interface AuthUser {
  id: number;
  email: string;
  role: Role;
  full_name: string | null;
  avatar_url: string | null;
}

function hash_token(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function create_session(db: Db, user_id: number): { token: string; expires_at: Date } {
  const token = randomBytes(32).toString('base64url');
  const expires_at = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);
  db.prepare('INSERT INTO session (id, user_id, expires_at) VALUES (?, ?, ?)').run(
    hash_token(token),
    user_id,
    expires_at.toISOString(),
  );
  return { token, expires_at };
}

export function find_session_user(db: Db, token: string): AuthUser | null {
  const id = hash_token(token);
  const row = db
    .prepare(
      `SELECT s.expires_at AS expires_at, u.id AS id, u.email AS email, u.role AS role, u.full_name AS full_name, u.avatar_url AS avatar_url
       FROM session s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(id) as unknown as (AuthUser & { expires_at: string }) | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM session WHERE id = ?').run(id);
    return null;
  }
  return { id: row.id, email: row.email, role: row.role, full_name: row.full_name, avatar_url: row.avatar_url ?? null };
}

export function destroy_session(db: Db, token: string): void {
  db.prepare('DELETE FROM session WHERE id = ?').run(hash_token(token));
}

export function destroy_user_sessions(db: Db, user_id: number): void {
  db.prepare('DELETE FROM session WHERE user_id = ?').run(user_id);
}

export function purge_expired_sessions(db: Db): void {
  db.prepare('DELETE FROM session WHERE expires_at <= ?').run(new Date().toISOString());
}
