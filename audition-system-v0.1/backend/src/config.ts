import { existsSync } from 'node:fs';
import path from 'node:path';

if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

function num(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const config = {
  port: num(process.env.PORT, 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  dbPath: path.resolve(process.env.DB_PATH ?? './data/audition.db'),
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? './uploads'),
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 10),
  sessionTtlHours: num(process.env.SESSION_TTL_HOURS, 168),
  cookieName: 'audition_sid',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  passwordResetEnabled: process.env.PASSWORD_RESET_ENABLED === 'true',
  seedAdminEmail: (process.env.SEED_ADMIN_EMAIL ?? 'admin@audition.local').trim().toLowerCase(),
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? '',
};
