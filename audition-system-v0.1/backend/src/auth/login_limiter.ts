import { AppError } from '../errors';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;

const failures = new Map<string, { count: number; reset_at: number }>();

export function check_login_allowed(key: string): void {
  const entry = failures.get(key);
  if (!entry) return;
  if (entry.reset_at <= Date.now()) {
    failures.delete(key);
    return;
  }
  if (entry.count >= MAX_FAILURES) {
    throw new AppError(429, 'too_many_attempts', 'too many failed attempts, try again later');
  }
}

export function record_login_failure(key: string): void {
  const now = Date.now();
  const entry = failures.get(key);
  if (!entry || entry.reset_at <= now) {
    failures.set(key, { count: 1, reset_at: now + WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export function clear_login_failures(key: string): void {
  failures.delete(key);
}
