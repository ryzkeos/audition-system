import { pathToFileURL } from 'node:url';
import { hash_password } from './auth/password';
import { config } from './config';
import { open_db, transaction, type Db } from './db';
import { insert_tail } from './linked_list';

export interface SeedOptions {
  admin_email: string;
  admin_password: string;
  demo: boolean;
}

const PLACEHOLDER_PASSWORD = 'change_me_before_seeding';

export async function run_seed(db: Db, options: SeedOptions): Promise<{ admin_created: boolean }> {
  if (options.admin_password.length < 8 || options.admin_password === PLACEHOLDER_PASSWORD) {
    throw new Error('set SEED_ADMIN_PASSWORD in .env to a real password of at least 8 characters');
  }
  const hash = await hash_password(options.admin_password);

  return transaction(db, () => {
    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(options.admin_email) as unknown as { id: number } | undefined;
    let admin_created = false;
    if (existing) {
      db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(existing.id);
    } else {
      db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')").run(
        options.admin_email,
        hash,
      );
      admin_created = true;
    }

    if (options.demo) {
      const has_event = db.prepare('SELECT id FROM audition_event LIMIT 1').get();
      if (!has_event) seed_demo(db);
    }
    return { admin_created };
  });
}

function seed_demo(db: Db): void {
  const event = db
    .prepare(
      `INSERT INTO audition_event (name, open_date, close_date, description, is_active)
       VALUES ('demo audition', date('now'), date('now', '+30 days'), 'A sample audition for trying out the system.', 1)`,
    )
    .run();
  const event_id = Number(event.lastInsertRowid);
  for (const category of ['singing', 'dancing']) {
    const row = db
      .prepare('INSERT INTO talent_category (event_id, name) VALUES (?, ?)')
      .run(event_id, category);
    const category_id = Number(row.lastInsertRowid);
    for (const [name, quota, pass_score] of [
      ['round a', 5, 80],
      ['round b', 3, 85],
      ['round c', 2, 90],
    ] as const) {
      const stage = db
        .prepare('INSERT INTO stage (category_id, name, quota, pass_score) VALUES (?, ?, ?, ?)')
        .run(category_id, name, quota, pass_score);
      insert_tail(db, 'stage', category_id, Number(stage.lastInsertRowid));
    }
  }
}

const is_main = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (is_main) {
  const db = open_db(config.dbPath);
  run_seed(db, {
    admin_email: config.seedAdminEmail,
    admin_password: config.seedAdminPassword,
    demo: process.argv.includes('--demo'),
  })
    .then(({ admin_created }) => {
      console.log(
        admin_created
          ? `created admin ${config.seedAdminEmail}`
          : `admin ${config.seedAdminEmail} already exists, role confirmed`,
      );
    })
    .catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      process.exitCode = 1;
    });
}
