import { AppError } from './errors';

function invalid(field: string, message: string): AppError {
  return new AppError(400, 'validation_error', message, { field });
}

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function clean_text(
  value: unknown,
  field: string,
  opts: { min?: number; max: number },
): string {
  if (typeof value !== 'string') throw invalid(field, `${field} is required`);
  const text = value.replace(CONTROL_CHARS, '').trim();
  const min = opts.min ?? 1;
  if (text.length < min) throw invalid(field, `${field} is required`);
  if (text.length > opts.max) throw invalid(field, `${field} must be at most ${opts.max} characters`);
  return text;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function valid_email(value: unknown): string {
  const email = clean_text(value, 'email', { max: 254 }).toLowerCase();
  if (!EMAIL_PATTERN.test(email)) throw invalid('email', 'enter a valid email address');
  return email;
}

export function valid_password(value: unknown): string {
  if (typeof value !== 'string') throw invalid('password', 'password is required');
  if (value.length < 8) throw invalid('password', 'password must be at least 8 characters');
  if (value.length > 128) throw invalid('password', 'password must be at most 128 characters');
  return value;
}

export function valid_int(value: unknown, field: string, min: number, max: number): number {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isInteger(parsed)) {
    throw invalid(field, `${field} must be a whole number`);
  }
  if (parsed < min || parsed > max) {
    throw invalid(field, `${field} must be between ${min} and ${max}`);
  }
  return parsed;
}

export function valid_id(value: unknown, field = 'id'): number {
  return valid_int(value, field, 1, Number.MAX_SAFE_INTEGER);
}
