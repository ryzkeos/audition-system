import { write_audit } from '../audit';
import { hash_password, verify_password } from '../auth/password';
import type { Role } from '../auth/sessions';
import { transaction, type Db } from '../db';
import { AppError, not_found } from '../errors';
import { AVATAR_URL_PATTERN } from '../uploads';
import { clean_text, valid_date, valid_email, valid_enum, valid_password } from '../validate';

export const GENDERS = ['female', 'male', 'non_binary', 'prefer_not_to_say'] as const;
export type Gender = (typeof GENDERS)[number];

export interface Profile {
  id: number;
  email: string;
  role: Role;
  full_name: string | null;
  phone: string | null;
  birthdate: string | null;
  gender: Gender | null;
  avatar_url: string | null;
  age: number | null;
  created_at: string;
}

export interface ProfileInput {
  email: string;
  full_name: string | null;
  phone: string | null;
  birthdate: string | null;
  gender: Gender | null;
}

export interface SignupDetails {
  full_name: string;
  phone: string | null;
  birthdate: string;
  gender: Gender;
}

export function age_on(birthdate: string, now: Date = new Date()): number {
  const [y, m, d] = birthdate.split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

function valid_birthdate(value: unknown, now: Date = new Date()): string {
  const text = valid_date(value, 'birthdate');
  const age = age_on(text, now);
  if (age < 0) throw new AppError(400, 'validation_error', 'birthdate cannot be in the future', { field: 'birthdate' });
  if (age > 120) throw new AppError(400, 'validation_error', 'enter a valid birthdate', { field: 'birthdate' });
  return text;
}

function optional_text(value: unknown): string | null {
  return value === undefined || value === null || (typeof value === 'string' && value.trim() === '')
    ? null
    : (value as string);
}

function valid_phone(value: unknown): string | null {
  const phone = optional_text(value);
  if (phone === null) return null;
  const cleaned = clean_text(phone, 'phone', { max: 30 });
  if (!PHONE_PATTERN.test(cleaned)) {
    throw new AppError(400, 'validation_error', 'enter a valid phone number', { field: 'phone' });
  }
  return cleaned;
}

export function parse_signup_input(body: Record<string, unknown>): {
  email: string;
  password: string;
  details: SignupDetails;
} {
  const email = valid_email(body.email);
  const password = valid_password(body.password);
  if (body.confirm_password !== undefined && body.confirm_password !== password) {
    throw new AppError(400, 'validation_error', 'passwords do not match', { field: 'confirm_password' });
  }
  return {
    email,
    password,
    details: {
      full_name: clean_text(body.full_name, 'full_name', { max: 100 }),
      phone: valid_phone(body.phone),
      birthdate: valid_birthdate(body.birthdate),
      gender: valid_enum(body.gender, 'gender', GENDERS),
    },
  };
}

const PHONE_PATTERN = /^[0-9+()\-\s]{6,30}$/;

export function get_profile(db: Db, user_id: number): Profile {
  const row = db
    .prepare('SELECT id, email, role, full_name, phone, birthdate, gender, avatar_url, created_at FROM users WHERE id = ?')
    .get(user_id) as unknown as Omit<Profile, 'age'> | undefined;
  if (!row) throw not_found('user');
  return { ...row, age: row.birthdate ? age_on(row.birthdate) : null };
}

export function parse_profile_input(body: Record<string, unknown>): ProfileInput {
  const full_name = optional_text(body.full_name);
  const birthdate = optional_text(body.birthdate);
  const gender = optional_text(body.gender);
  return {
    email: valid_email(body.email),
    full_name: full_name === null ? null : clean_text(full_name, 'full_name', { max: 100 }),
    phone: valid_phone(body.phone),
    birthdate: birthdate === null ? null : valid_birthdate(birthdate),
    gender: gender === null ? null : valid_enum(gender, 'gender', GENDERS),
  };
}

export function update_profile(db: Db, user_id: number, input: ProfileInput): Profile {
  return transaction(db, () => {
    get_profile(db, user_id);
    const taken = db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?').get(input.email, user_id);
    if (taken) throw new AppError(409, 'email_taken', 'an account with this email already exists', { field: 'email' });
    db.prepare('UPDATE users SET email = ?, full_name = ?, phone = ?, birthdate = ?, gender = ? WHERE id = ?').run(
      input.email,
      input.full_name,
      input.phone,
      input.birthdate,
      input.gender,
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

export function parse_avatar_input(body: Record<string, unknown>): string | null {
  const value = body.avatar_url;
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !AVATAR_URL_PATTERN.test(value)) {
    throw new AppError(400, 'validation_error', 'upload a jpeg, png or webp image', { field: 'avatar_url' });
  }
  return value;
}

export function set_avatar(db: Db, user_id: number, avatar_url: string | null): Profile {
  return transaction(db, () => {
    get_profile(db, user_id);
    db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(avatar_url, user_id);
    write_audit(db, { actor_id: user_id, action: avatar_url ? 'profile.avatar' : 'profile.avatar.remove' });
    return get_profile(db, user_id);
  });
}
