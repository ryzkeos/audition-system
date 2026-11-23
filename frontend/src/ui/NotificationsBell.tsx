import { useCallback, useEffect, useState } from 'react';
import { admin_api } from '../api/admin';
import { format_datetime, title_case } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { EmptyState, ErrorState, SkeletonBlock } from './States';

const POLL_MS = 30000;

function NotificationList({ onChanged }: { onChanged: () => void }) {
  const list = useAsync(() => admin_api.notifications({ page: 1, page_size: 20 }), []);

  async function read(id: number) {
    try {
      await admin_api.read_notification(id);
      list.reload();
      onChanged();
    } catch {
      list.reload();
    }
  }

  async function read_all() {
    try {
      await admin_api.read_all_notifications();
    } finally {
      list.reload();
      onChanged();
    }
  }

  if (list.error && !list.data) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (!list.data) return <SkeletonBlock rows={3} height="3.5rem" />;
  if (list.data.items.length === 0) return <EmptyState title="No Notifications Yet" />;

  return (
    <>
      <button type="button" className="btn btn-quiet btn-sm" onClick={() => void read_all()} disabled={list.data.unread === 0}>
        Mark All as Read
      </button>
      <ul className="notice-list">
        {list.data.items.map((n) => (
          <li key={n.id} className="notice-item" data-unread={n.read === 0 ? 'true' : undefined}>
            <span>{title_case(n.body)}</span>
            <span className="muted">
              {format_datetime(n.created_at)}
              {n.read === 0 ? ' (Unread)' : ''}
            </span>
            {n.read === 0 ? (
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => void read(n.id)}>
                Mark as Read
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

export function NotificationsBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const refresh = useCallback(() => {
    admin_api
      .notifications({ unread: true, page: 1, page_size: 1 })
      .then((r) => setUnread(r.unread))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  return (
    <>
      <div className="bell-wrap">
        <button
          type="button"
          className="btn btn-quiet btn-icon"
          aria-label={unread > 0 ? `Notifications, ${unread} Unread` : 'Notifications'}
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <Icon name="bell" />
        </button>
        {unread > 0 ? (
          <span className="bell-count" aria-hidden="true">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </div>
      {open ? (
        <Modal
          title="Notifications"
          onClose={() => {
            setOpen(false);
            refresh();
          }}
        >
          <NotificationList onChanged={refresh} />
        </Modal>
      ) : null}
    </>
  );
}
