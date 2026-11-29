import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { hash_password } from './auth/password';
import { config } from './config';
import { open_db, transaction, type Db } from './db';
import { valid_email, valid_password } from './validate';

export interface SeedOptions {
  admin_email: string;
  admin_password: string;
  admin_name: string;
}

export async function run_seed(db: Db, options: SeedOptions): Promise<{ admin_created: boolean }> {
  const email = valid_email(options.admin_email);
  const hash = await hash_password(valid_password(options.admin_password));

  return transaction(db, () => {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as unknown as
      | { id: number }
      | undefined;
    if (existing) {
      db.prepare("UPDATE users SET role = 'admin', full_name = COALESCE(full_name, ?) WHERE id = ?").run(
        options.admin_name,
        existing.id,
      );
      return { admin_created: false };
    }
    db.prepare("INSERT INTO users (email, password_hash, role, full_name) VALUES (?, ?, 'admin', ?)").run(
      email,
      hash,
      options.admin_name,
    );
    return { admin_created: true };
  });
}

export function reset_data(db: Db, upload_dir: string): { tables: number; files: number } {
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as unknown as Array<{ name: string }>;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    transaction(db, () => {
      for (const table of tables) db.exec(`DELETE FROM "${table.name}"`);
      db.exec("DELETE FROM sqlite_sequence");
    });
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  let files = 0;
  try {
    for (const name of readdirSync(upload_dir)) {
      if (name === '.gitkeep') continue;
      rmSync(path.join(upload_dir, name), { recursive: true, force: true });
      files += 1;
    }
  } catch {
    files = 0;
  }
  return { tables: tables.length, files };
}

const is_main = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

async function main(): Promise<void> {
  const db = open_db(config.dbPath);
  const reset = process.argv.includes('--reset');
  const info = process.argv.includes('--info');

  if (reset) {
    const result = reset_data(db, config.uploadDir);
    console.log(`wiped ${result.tables} tables and ${result.files} uploaded files`);
    console.log('run npm run seed to create the admin again');
    return;
  }

  const { admin_created } = await run_seed(db, {
    admin_email: config.seedAdminEmail,
    admin_password: config.seedAdminPassword,
    admin_name: config.seedAdminName,
  });
  console.log(
    admin_created
      ? `created admin ${config.seedAdminEmail} (${config.seedAdminName})`
      : `admin ${config.seedAdminEmail} already exists, role confirmed`,
  );

  if (info) {
    const { seed_mockup, MOCK_PASSWORD } = await import('./mockup');
    const result = await seed_mockup(db, config.uploadDir);
    if (!result) {
      console.log('mockup information is already loaded, run npm run seed:reset first to load it again');
      return;
    }
    console.log(`loaded ${result.events} events, ${result.users} applicants and ${result.applications} applications`);
    console.log(`applicant accounts use the password ${MOCK_PASSWORD}, for example ${result.sample_email}`);
  }
}

if (is_main) {
  main().catch((err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  });
}
