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
  port: num(process.env.PORT, 4003),
  host: process.env.HOST?.trim() || '0.0.0.0',
  frontendOrigins: (process.env.FRONTEND_ORIGIN ?? 'http://localhost:6003,http://127.0.0.1:6003')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin !== ''),
  allowLanOrigins: process.env.ALLOW_LAN_ORIGINS !== 'false',
  dbPath: path.resolve(process.env.DB_PATH ?? './data/audition.db'),
  uploadDir: path.resolve(process.env.UPLOAD_DIR ?? './uploads'),
  maxUploadMb: num(process.env.MAX_UPLOAD_MB, 10),
  sessionTtlHours: num(process.env.SESSION_TTL_HOURS, 168),
  cookieName: 'audition_sid',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  passwordResetEnabled: process.env.PASSWORD_RESET_ENABLED === 'true',
  seedAdminEmail: (process.env.SEED_ADMIN_EMAIL ?? 'admin@local.com').trim().toLowerCase(),
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'admin777',
  seedAdminName: (process.env.SEED_ADMIN_NAME ?? 'John Ruenz').trim(),
};
