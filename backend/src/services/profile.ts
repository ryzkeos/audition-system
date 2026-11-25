import { write_audit } from '../audit';
import { hash_password, verify_password } from '../auth/password';
import type { Role } from '../auth/sessions';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';
import { clean_text, valid_email, valid_password } from '../validate';

export interface Profile {
  id: number;
  email: string;
  role: Role;
  full_name: string | null;
  phone: string | null;
  created_at: string;
}

export interface ProfileInput {
  email: string;
  full_name: string | null;
  phone: string | null;
}

const PHONE_PATTERN = /^[0-9+()\-\s]{6,30}$/;

export function get_profile(db: Db, user_id: number): Profile {
  const row = db
    .prepare('SELECT id, email, role, full_name, phone, created_at FROM users WHERE id = ?')
    .get(user_id) as unknown as Profile | undefined;
  if (!row) throw not_found('user');
  return row;
}

export function parse_profile_input(body: Record<string, unknown>): ProfileInput {
  const optional = (value: unknown): string | null =>
    value === undefined || value === null || (typeof value === 'string' && value.trim() === '') ? null : (value as string);
  const full_name = optional(body.full_name);
  const phone = optional(body.phone);
  const cleaned_phone = phone === null ? null : clean_text(phone, 'phone', { max: 30 });
  if (cleaned_phone !== null && !PHONE_PATTERN.test(cleaned_phone)) {
    throw new AppError(400, 'validation_error', 'enter a valid phone number', { field: 'phone' });
  }
  return {
    email: valid_email(body.email),
    full_name: full_name === null ? null : clean_text(full_name, 'full_name', { max: 100 }),
    phone: cleaned_phone,
  };
}

export function update_profile(db: Db, user_id: number, input: ProfileInput): Profile {
  return transaction(db, () => {
    get_profile(db, user_id);
    const taken = db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').get(input.email, user_id);
    if (taken) throw new AppError(409, 'email_taken', 'an account with this email already exists', { field: 'email' });
    db.prepare('UPDATE users SET email = ?, full_name = ?, phone = ? WHERE id = ?').run(
      input.email,
      input.full_name,
      input.phone,
      user_id,
    );
    write_audit(db, { actor_id: user_id, action: 'profile.update' });
    return get_profile(db, user_id);
  });
}

export async function change_own_password(
  db: Db,
  user_id: number,
  current: unknown,
  next: unknown,
): Promise<void> {
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user_id) as unknown as
    | { password_hash: string }
    | undefined;
  if (!row) throw not_found('user');
  if (typeof current !== 'string' || !(await verify_password(current, row.password_hash))) {
    throw new AppError(400, 'validation_error', 'current password is incorrect', { field: 'current_password' });
  }
  const password = valid_password(next);
  const hash = await hash_password(password);
  transaction(db, () => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, user_id);
    write_audit(db, { actor_id: user_id, action: 'profile.password' });
  });
}
