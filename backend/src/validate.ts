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

export function valid_bool(value: unknown, field: string): boolean {
  if (value === true || value === 'true' || value === '1' || value === 1) return true;
  if (value === false || value === 'false' || value === '0' || value === 0) return false;
  throw invalid(field, `${field} must be true or false`);
}

export function valid_enum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[],
): T {
  if (typeof value === 'string' && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw invalid(field, `${field} must be one of: ${allowed.join(', ')}`);
}

export function valid_date(value: unknown, field: string): string {
  const text = clean_text(value, field, { max: 10 });
  const parsed = new Date(`${text}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(text) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== text
  ) {
    throw invalid(field, `${field} must be a date like 2026-12-31`);
  }
  return text;
}

export function valid_slot(value: unknown, field: string): string {
  const text = clean_text(value, field, { max: 16 });
  const parsed = new Date(`${text}:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text) ||
    Number.isNaN(parsed.getTime()) ||
    parsed.toISOString().slice(0, 16) !== text
  ) {
    throw invalid(field, `${field} must look like 2026-12-31T14:30`);
  }
  return text;
}

export interface Paging {
  page: number;
  page_size: number;
  offset: number;
}

export function parse_paging(query: Record<string, unknown>): Paging {
  const page = query.page === undefined ? 1 : valid_int(query.page, 'page', 1, 1_000_000);
  const page_size = query.page_size === undefined ? 20 : valid_int(query.page_size, 'page_size', 1, 100);
  return { page, page_size, offset: (page - 1) * page_size };
}
