import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { hash_password } from './auth/password';
import type { Db } from './db';
import * as ap from './services/applicants';
import { add_note } from './services/collab';
import { create_category, create_event, set_event_open } from './services/events';
import { create_stage } from './services/stages';

export const MOCK_PASSWORD = 'mockup777';

type Gender = 'female' | 'male' | 'non_binary' | 'prefer_not_to_say';

interface MockUser {
  first: string;
  last: string;
  phone: string;
  birthdate: string;
  gender: Gender;
  picture: boolean;
}

const USERS: MockUser[] = [
  { first: 'Mia', last: 'Santos', phone: '09171230001', birthdate: '2005-03-14', gender: 'female', picture: true },
  { first: 'Noah', last: 'Reyes', phone: '09171230002', birthdate: '2004-11-02', gender: 'male', picture: true },
  { first: 'Ava', last: 'Cruz', phone: '09171230003', birthdate: '2006-07-21', gender: 'female', picture: false },
  { first: 'Liam', last: 'Garcia', phone: '09171230004', birthdate: '2005-01-30', gender: 'male', picture: true },
  { first: 'Zoe', last: 'Ramos', phone: '09171230005', birthdate: '2003-09-09', gender: 'female', picture: true },
  { first: 'Ethan', last: 'Bautista', phone: '09171230006', birthdate: '2004-05-17', gender: 'male', picture: false },
  { first: 'Isla', last: 'Torres', phone: '09171230007', birthdate: '2006-12-25', gender: 'female', picture: true },
  { first: 'Lucas', last: 'Flores', phone: '09171230008', birthdate: '2005-08-08', gender: 'male', picture: false },
  { first: 'Chloe', last: 'Mendoza', phone: '09171230009', birthdate: '2004-02-19', gender: 'female', picture: true },
  { first: 'Mateo', last: 'Castillo', phone: '09171230010', birthdate: '2005-10-03', gender: 'male', picture: true },
  { first: 'Sofia', last: 'Aquino', phone: '09171230011', birthdate: '2006-04-12', gender: 'female', picture: false },
  { first: 'Jacob', last: 'Villanueva', phone: '09171230012', birthdate: '2003-06-28', gender: 'male', picture: true },
  { first: 'Emma', last: 'Dela Cruz', phone: '09171230013', birthdate: '2005-09-15', gender: 'female', picture: true },
  { first: 'Oliver', last: 'Navarro', phone: '09171230014', birthdate: '2004-12-01', gender: 'male', picture: false },
  { first: 'Harper', last: 'Gonzales', phone: '09171230015', birthdate: '2006-02-23', gender: 'non_binary', picture: true },
  { first: 'Elijah', last: 'Pascual', phone: '09171230016', birthdate: '2005-05-06', gender: 'male', picture: true },
  { first: 'Amelia', last: 'Soriano', phone: '09171230017', birthdate: '2004-08-30', gender: 'female', picture: false },
  { first: 'Henry', last: 'Lim', phone: '09171230018', birthdate: '2005-11-11', gender: 'prefer_not_to_say', picture: true },
];

type Outcome =
  | { kind: 'pending'; flagged?: boolean; note?: string }
  | { kind: 'rejected'; reason: string }
  | { kind: 'withdrawn' }
  | { kind: 'scheduled'; days: number }
  | { kind: 'scored'; days: number; score: number; advance?: boolean }
  | { kind: 'path'; steps: Array<{ days: number; score: number }>; final: 'pending' | { days: number } };

interface MockApplication {
  user: number;
  category: string;
  talent: string;
  reason: string;
  outcome: Outcome;
  age_days: number;
}

const APPLICATIONS: MockApplication[] = [
  { user: 0, category: 'Singing', talent: 'Pop vocals', reason: 'I have sung in the school choir for four years and want to perform solo for the first time.', outcome: { kind: 'path', steps: [{ days: -6, score: 86 }], final: { days: 4 } }, age_days: 9 },
  { user: 1, category: 'Singing', talent: 'R&B vocals', reason: 'Singing is how I relax, and I would like to share it with a real audience.', outcome: { kind: 'path', steps: [{ days: -5, score: 88 }], final: 'pending' }, age_days: 8 },
  { user: 2, category: 'Singing', talent: 'Opera soprano', reason: 'I train with a voice teacher every week and this is my first stage audition.', outcome: { kind: 'scheduled', days: 3 }, age_days: 6 },
  { user: 3, category: 'Singing', talent: 'Acoustic ballads', reason: 'I write my own songs and want feedback from the judges.', outcome: { kind: 'scored', days: -2, score: 62 }, age_days: 7 },
  { user: 4, category: 'Singing', talent: 'Jazz vocals', reason: 'Jazz is my favorite genre and I perform at small cafes on weekends.', outcome: { kind: 'pending', flagged: true, note: 'Strong tone, check that the backing track is allowed.' }, age_days: 3 },
  { user: 5, category: 'Singing', talent: 'Rock vocals', reason: 'I front a school band and want to try a solo.', outcome: { kind: 'rejected', reason: 'The recording was too noisy to judge. Please apply again with a clearer entry.' }, age_days: 5 },
  { user: 6, category: 'Singing', talent: 'Folk singing', reason: 'My family sings together at every gathering and I want to carry that on stage.', outcome: { kind: 'pending' }, age_days: 2 },
  { user: 7, category: 'Singing', talent: 'Rap', reason: 'I have been writing verses since grade school and need a real stage.', outcome: { kind: 'pending' }, age_days: 1 },
  { user: 8, category: 'Dancing', talent: 'Ballet', reason: 'I have trained in ballet for ten years and love performing.', outcome: { kind: 'path', steps: [{ days: -8, score: 92 }, { days: -1, score: 90 }], final: 'pending' }, age_days: 10 },
  { user: 9, category: 'Dancing', talent: 'Contemporary dance', reason: 'Dance lets me say what I cannot say in words.', outcome: { kind: 'scored', days: -1, score: 81 }, age_days: 6 },
  { user: 10, category: 'Dancing', talent: 'Hip hop', reason: 'I lead our school dance crew and we practice every day.', outcome: { kind: 'pending' }, age_days: 2 },
  { user: 11, category: 'Dancing', talent: 'Breakdance', reason: 'I learned breaking from online videos and want to test myself.', outcome: { kind: 'withdrawn' }, age_days: 4 },
  { user: 12, category: 'Instrumental', talent: 'Violin', reason: 'I have played the violin since I was seven and joined the school orchestra.', outcome: { kind: 'scheduled', days: 2 }, age_days: 5 },
  { user: 13, category: 'Instrumental', talent: 'Piano', reason: 'I play classical and film music and would like to perform one piece.', outcome: { kind: 'pending' }, age_days: 1 },
  { user: 14, category: 'Hip Hop', talent: 'Popping', reason: 'Popping is my style and I want to battle in front of a crowd.', outcome: { kind: 'scored', days: -3, score: 74 }, age_days: 4 },
  { user: 15, category: 'Hip Hop', talent: 'Locking', reason: 'I joined a street dance club last year and want to compete.', outcome: { kind: 'pending' }, age_days: 2 },
  { user: 16, category: 'Contemporary', talent: 'Lyrical dance', reason: 'I choreograph my own routines and want to share one.', outcome: { kind: 'pending' }, age_days: 1 },
  { user: 17, category: 'Contemporary', talent: 'Modern dance', reason: 'I have studied modern dance for six years.', outcome: { kind: 'scheduled', days: 5 }, age_days: 3 },
];

interface MockEvent {
  name: string;
  description: string;
  open_offset: number;
  close_offset: number;
  categories: Array<{ name: string; stages: Array<[string, number, number]> }>;
}

const EVENTS: MockEvent[] = [
  {
    name: 'Spotlight Talent Night',
    description: 'The big school talent night. Show your voice, your moves or your instrument to a live panel of judges.',
    open_offset: -10,
    close_offset: 30,
    categories: ['Singing', 'Dancing', 'Instrumental'].map((name) => ({
      name,
      stages: [
        ['Screening', 8, 75],
        ['Semi Finals', 5, 80],
        ['Grand Finals', 3, 85],
      ],
    })),
  },
  {
    name: 'Campus Dance Battle',
    description: 'A friendly dance battle between crews and solo dancers from every year level.',
    open_offset: -5,
    close_offset: 20,
    categories: ['Hip Hop', 'Contemporary'].map((name) => ({
      name,
      stages: [
        ['Qualifier', 6, 70],
        ['Finals', 3, 85],
      ],
    })),
  },
  {
    name: 'Poetry And Spoken Word',
    description: 'An open mic for poets and storytellers. Applications open soon.',
    open_offset: 14,
    close_offset: 40,
    categories: [{ name: 'Poetry', stages: [['Open Mic', 10, 70]] }],
  },
];

const PALETTE: Array<[number, number, number]> = [
  [37, 99, 235],
  [219, 39, 119],
  [5, 150, 105],
  [217, 119, 6],
  [124, 58, 237],
  [220, 38, 38],
  [8, 145, 178],
  [101, 163, 13],
];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function day(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function png(width: number, height: number, pixel: (x: number, y: number) => [number, number, number]): Buffer {
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const base = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = pixel(x, y);
      rows[base + 1 + x * 3] = r;
      rows[base + 2 + x * 3] = g;
      rows[base + 3 + x * 3] = b;
    }
  }
  function chunk(type: string, data: Buffer): Buffer {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const tail = Buffer.alloc(4);
    tail.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([head, body, tail]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function mix(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function save_png(dir: string, data: Buffer): string {
  mkdirSync(dir, { recursive: true });
  const name = `${randomBytes(16).toString('hex')}.png`;
  writeFileSync(path.join(dir, name), data, { flag: 'wx' });
  return `/api/media/${name}`;
}

function talent_image(dir: string, seed: number): string {
  const a = PALETTE[seed % PALETTE.length]!;
  const b = PALETTE[(seed + 3) % PALETTE.length]!;
  return save_png(
    dir,
    png(320, 200, (x, y) => {
      const t = (x / 320 + y / 200) / 2;
      const beam = Math.abs(x - 160 - (y - 100) * 0.6) < 18 ? 0.35 : 0;
      return [mix(a[0], b[0], t) + beam * 80, mix(a[1], b[1], t) + beam * 80, mix(a[2], b[2], t) + beam * 80].map((v) =>
        Math.min(255, Math.round(v)),
      ) as [number, number, number];
    }),
  );
}

function avatar_image(dir: string, seed: number): string {
  const a = PALETTE[seed % PALETTE.length]!;
  const b = PALETTE[(seed + 2) % PALETTE.length]!;
  return save_png(
    dir,
    png(96, 96, (x, y) => {
      const t = y / 96;
      const head = (x - 48) ** 2 + (y - 38) ** 2 < 17 ** 2 || (x - 48) ** 2 + (y - 96) ** 2 < 34 ** 2;
      return head ? [245, 245, 245] : [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
    }),
  );
}

function backdate(db: Db, applicant_id: number, days: number): void {
  db.prepare(
    "UPDATE applicant SET created_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?) WHERE id = ?",
  ).run(`-${days} days`, applicant_id);
}

export async function seed_mockup(
  db: Db,
  upload_dir: string,
): Promise<{ events: number; users: number; applications: number; sample_email: string } | null> {
  if (db.prepare('SELECT id FROM audition_event WHERE name = ?').get(EVENTS[0]!.name)) return null;
  const admin = db.prepare("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1").get() as unknown as
    | { id: number }
    | undefined;
  if (!admin) throw new Error('create the admin first with npm run seed');

  const categories = new Map<string, number>();
  for (const event of EVENTS) {
    const created = create_event(db, admin.id, {
      name: event.name,
      description: event.description,
      open_date: day(event.open_offset),
      close_date: day(event.close_offset),
    });
    set_event_open(db, admin.id, created.id, true);
    for (const category of event.categories) {
      const row = create_category(db, admin.id, created.id, category.name);
      categories.set(category.name, row.id);
      for (const [name, quota, pass_score] of category.stages) {
        create_stage(db, admin.id, row.id, { name, quota, pass_score });
      }
    }
  }

  const hash = await hash_password(MOCK_PASSWORD);
  const user_ids: number[] = [];
  USERS.forEach((u, index) => {
    const email = `${u.first}.${u.last}`.toLowerCase().replace(/\s+/g, '') + '@mock.local';
    const result = db
      .prepare(
        `INSERT INTO users (email, password_hash, role, full_name, phone, birthdate, gender, avatar_url)
         VALUES (?, ?, 'user', ?, ?, ?, ?, ?)`,
      )
      .run(
        email,
        hash,
        `${u.first} ${u.last}`,
        u.phone,
        u.birthdate,
        u.gender,
        u.picture ? avatar_image(upload_dir, index) : null,
      );
    user_ids.push(Number(result.lastInsertRowid));
  });

  let applications = 0;
  APPLICATIONS.forEach((a, index) => {
    const user = USERS[a.user]!;
    const user_id = user_ids[a.user]!;
    const category_id = categories.get(a.category)!;
    const created = ap.apply(db, user_id, {
      category_id,
      name: `${user.first} ${user.last}`,
      talent: a.talent,
      reason: a.reason,
      media_url: talent_image(upload_dir, index),
    });
    applications += 1;
    const id = created.id;
    const slot = (days: number, hour = 10) => `${day(days)}T${pad(hour)}:00`;
    const outcome = a.outcome;
    if (outcome.kind === 'pending') {
      if (outcome.flagged) ap.set_flag(db, admin.id, id, true);
      if (outcome.note) add_note(db, admin.id, id, outcome.note);
    } else if (outcome.kind === 'rejected') {
      ap.reject(db, admin.id, id, outcome.reason);
    } else if (outcome.kind === 'withdrawn') {
      ap.withdraw(db, user_id, id);
    } else if (outcome.kind === 'scheduled') {
      ap.approve(db, admin.id, id);
      ap.set_slot(db, admin.id, id, slot(outcome.days, 14));
    } else if (outcome.kind === 'scored') {
      ap.approve(db, admin.id, id);
      ap.set_slot(db, admin.id, id, slot(outcome.days, 14));
      ap.set_score(db, admin.id, id, outcome.score);
    } else {
      for (const step of outcome.steps) {
        ap.approve(db, admin.id, id);
        ap.set_slot(db, admin.id, id, slot(step.days, 11));
        ap.set_score(db, admin.id, id, step.score);
        ap.advance(db, admin.id, id);
      }
      if (outcome.final !== 'pending') {
        ap.approve(db, admin.id, id);
        ap.set_slot(db, admin.id, id, slot(outcome.final.days, 15));
      }
    }
    backdate(db, id, a.age_days);
  });

  return {
    events: EVENTS.length,
    users: USERS.length,
    applications,
    sample_email: `${USERS[0]!.first}.${USERS[0]!.last}`.toLowerCase() + '@mock.local',
  };
}
