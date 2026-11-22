import type { Db } from '../db';
import { not_found } from '../errors';
import type { Paging } from '../validate';

export type NotificationType =
  | 'new_application'
  | 'withdrawal'
  | 'message'
  | 'status'
  | 'schedule';

export interface NotificationRow {
  id: number;
  user_id: number;
  type: string;
  body: string;
  read: number;
  created_at: string;
}

export function notify(db: Db, user_id: number, type: NotificationType, body: string): void {
  db.prepare('INSERT INTO notification (user_id, type, body) VALUES (?, ?, ?)').run(
    user_id,
    type,
    body,
  );
}

export function notify_admins(db: Db, type: NotificationType, body: string): void {
  const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all() as unknown as Array<{
    id: number;
  }>;
  for (const admin of admins) notify(db, admin.id, type, body);
}

export function list_notifications(
  db: Db,
  user_id: number,
  paging: Paging,
  unread_only: boolean,
): { items: NotificationRow[]; total: number; page: number; page_size: number } {
  const where = unread_only ? 'user_id = ? AND read = 0' : 'user_id = ?';
  const total = (
    db.prepare(`SELECT COUNT(*) AS n FROM notification WHERE ${where}`).get(user_id) as unknown as {
      n: number;
    }
  ).n;
  const items = db
    .prepare(
      `SELECT id, user_id, type, body, read, created_at FROM notification
       WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
    .all(user_id, paging.page_size, paging.offset) as unknown as NotificationRow[];
  return { items, total, page: paging.page, page_size: paging.page_size };
}

export function unread_count(db: Db, user_id: number): number {
  return (
    db
      .prepare('SELECT COUNT(*) AS n FROM notification WHERE user_id = ? AND read = 0')
      .get(user_id) as unknown as { n: number }
  ).n;
}

export function mark_read(db: Db, user_id: number, id: number): void {
  const result = db
    .prepare('UPDATE notification SET read = 1 WHERE id = ? AND user_id = ?')
    .run(id, user_id);
  if (Number(result.changes) === 0) throw not_found('notification');
}

export function mark_all_read(db: Db, user_id: number): number {
  const result = db
    .prepare('UPDATE notification SET read = 1 WHERE user_id = ? AND read = 0')
    .run(user_id);
  return Number(result.changes);
}
