import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { UserApplication } from '../../api/types';
import { user_api } from '../../api/user';
import { useAuth } from '../../auth/AuthContext';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { Avatar, StatusBadge } from '../../ui/Bits';
import { ConfirmModal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { MessagesDialog } from './MessagesDialog';

function ApplicationCard({
  app,
  avatar_url,
  onMessages,
  onWithdraw,
}: {
  app: UserApplication;
  avatar_url: string | null;
  onMessages: (a: UserApplication) => void;
  onWithdraw: (a: UserApplication) => void;
}) {
  const active = app.status === 'pending' || app.status === 'approved';
  return (
    <li className="app-card">
      <div className="app-card-head">
        <Avatar name={app.name} url={avatar_url} />
        <div className="app-card-title">
          <strong>{app.name}</strong>
          <span className="muted ellipsis" title={`${app.event_name}, ${app.category_name}, ${app.talent}`}>
            {app.event_name}, {app.category_name}, {app.talent}
          </span>
        </div>
        <StatusBadge status={app.status} />
      </div>
      <dl className="detail-grid">
        <div>
          <dt>Event</dt>
          <dd>{app.event_name}</dd>
        </div>
        <div>
          <dt>Stage</dt>
          <dd>{app.stage_name}</dd>
        </div>
        <div>
          <dt>Score</dt>
          <dd>{format_score(app.score)}</dd>
        </div>
        <div>
          <dt>Audition Slot</dt>
          <dd>{app.audition_slot ? format_datetime(app.audition_slot) : 'Not Scheduled Yet'}</dd>
        </div>
        <div>
          <dt>Applied</dt>
          <dd>{format_datetime(app.created_at)}</dd>
        </div>
      </dl>
      {app.status === 'rejected' && app.reject_reason ? <p className="muted">Reason: {app.reject_reason}</p> : null}
      {app.media_url ? (
        <div className="app-media">
          {/\.(mp4|webm)$/.test(app.media_url) ? (
            <video src={app.media_url} controls preload="metadata" />
          ) : (
            <img src={app.media_url} alt={`Media for ${app.name}`} loading="lazy" />
          )}
        </div>
      ) : null}
      {app.reason ? (
        <p className="event-desc reason" tabIndex={0}>
          {app.reason}
        </p>
      ) : null}
      <div className="btn-row">
        <button type="button" className="btn" onClick={() => onMessages(app)}>
          Messages
        </button>
        {active ? (
          <button type="button" className="btn btn-quiet" onClick={() => onWithdraw(app)}>
            Withdraw
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function MyApplicationsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const list = useAsync(() => user_api.applications(), []);
  const [thread, setThread] = useState<UserApplication | null>(null);
  const [leaving, setLeaving] = useState<UserApplication | null>(null);

  return (
    <main className="page">
      <div className="page-head">
        <h1>My Applications</h1>
        <Link to="/dashboard" className="btn btn-sm">
          Browse Events
        </Link>
      </div>
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <SkeletonBlock rows={3} height="9rem" />
      ) : list.data.applications.length === 0 ? (
        <EmptyState
          title="No Applications Yet"
          hint="Pick an Open Event to Apply To"
          action={
            <Link to="/dashboard" className="btn">
              Browse Events
            </Link>
          }
        />
      ) : (
        <ul className="app-list">
          {list.data.applications.map((a) => (
            <ApplicationCard key={a.id} app={a} avatar_url={user?.avatar_url ?? null} onMessages={setThread} onWithdraw={setLeaving} />
          ))}
        </ul>
      )}
      {thread ? <MessagesDialog target={thread} onClose={() => setThread(null)} /> : null}
      {leaving ? (
        <ConfirmModal
          title="Withdraw Application"
          message={`Withdraw Your ${leaving.category_name} Application? You Can Apply Again Afterwards.`}
          confirm_label="Withdraw"
          danger
          onConfirm={async () => {
            await user_api.withdraw(leaving.id);
            toast.push('success', 'Application Withdrawn');
            list.reload();
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </main>
  );
}
