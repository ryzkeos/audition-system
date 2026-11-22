import { write_audit } from '../audit';
import type { AuthUser } from '../auth/sessions';
import { transaction, type Db } from '../db';
import { not_found } from '../errors';
import { load_applicant } from './applicants';
import { notify, notify_admins } from './notifications';

export interface NoteRow {
  id: number;
  applicant_id: number;
  admin_id: number;
  admin_email: string;
  body: string;
  created_at: string;
}

export interface MessageRow {
  id: number;
  applicant_id: number;
  sender_id: number;
  sender_role: string;
  body: string;
  created_at: string;
}

export function add_note(db: Db, admin_id: number, applicant_id: number, body: string): NoteRow[] {
  return transaction(db, () => {
    const applicant = load_applicant(db, applicant_id);
    db.prepare('INSERT INTO note (applicant_id, admin_id, body) VALUES (?, ?, ?)').run(
      applicant_id,
      admin_id,
      body,
    );
    write_audit(db, {
      actor_id: admin_id,
      action: 'applicant.note',
      applicant_id,
      to_stage_id: applicant.stage_id,
    });
    return list_notes(db, applicant_id);
  });
}

export function list_notes(db: Db, applicant_id: number): NoteRow[] {
  load_applicant(db, applicant_id);
  return db
    .prepare(
      `SELECT n.id, n.applicant_id, n.admin_id, u.email AS admin_email, n.body, n.created_at
       FROM note n JOIN users u ON u.id = n.admin_id
       WHERE n.applicant_id = ? ORDER BY n.id`,
    )
    .all(applicant_id) as unknown as NoteRow[];
}

function assert_thread_access(db: Db, user: AuthUser, applicant_id: number) {
  const applicant = load_applicant(db, applicant_id);
  if (user.role !== 'admin' && applicant.user_id !== user.id) throw not_found('application');
  return applicant;
}

export function list_messages(db: Db, user: AuthUser, applicant_id: number): MessageRow[] {
  assert_thread_access(db, user, applicant_id);
  return db
    .prepare(
      `SELECT m.id, m.applicant_id, m.sender_id, u.role AS sender_role, m.body, m.created_at
       FROM message m JOIN users u ON u.id = m.sender_id
       WHERE m.applicant_id = ? ORDER BY m.id`,
    )
    .all(applicant_id) as unknown as MessageRow[];
}

export function send_message(
  db: Db,
  user: AuthUser,
  applicant_id: number,
  body: string,
): MessageRow[] {
  return transaction(db, () => {
    const applicant = assert_thread_access(db, user, applicant_id);
    db.prepare('INSERT INTO message (applicant_id, sender_id, body) VALUES (?, ?, ?)').run(
      applicant_id,
      user.id,
      body,
    );
    write_audit(db, {
      actor_id: user.id,
      action: 'applicant.message',
      applicant_id,
      to_stage_id: applicant.stage_id,
    });
    if (user.role === 'admin') {
      notify(db, applicant.user_id, 'message', 'you have a new message about your application');
    } else {
      notify_admins(db, 'message', `${applicant.name} sent a message`);
    }
    return list_messages(db, user, applicant_id);
  });
}
