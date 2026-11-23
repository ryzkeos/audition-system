import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { UserApplication } from '../../api/types';
import { user_api } from '../../api/user';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { Avatar, StatusBadge } from '../../ui/Bits';
import { ConfirmModal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { MessagesDialog } from './MessagesDialog';

function ApplicationCard({
  app,
  onMessages,
  onWithdraw,
}: {
  app: UserApplication;
  onMessages: (a: UserApplication) => void;
  onWithdraw: (a: UserApplication) => void;
}) {
  const active = app.status === 'pending' || app.status === 'approved';
  return (
    <li className="app-card">
      <div className="app-card-head">
        <Avatar name={app.name} url={app.media_url} />
        <div className="app-card-title">
          <strong>{app.name}</strong>
          <span className="muted">
            {app.category_name}, {app.talent}
          </span>
        </div>
        <StatusBadge status={app.status} />
      </div>
      <dl className="detail-grid">
        <div>
          <dt>stage</dt>
          <dd>{app.stage_name}</dd>
        </div>
        <div>
          <dt>score</dt>
          <dd>{format_score(app.score)}</dd>
        </div>
        <div>
          <dt>audition slot</dt>
          <dd>{app.audition_slot ? format_datetime(app.audition_slot) : 'not scheduled yet'}</dd>
        </div>
        <div>
          <dt>applied</dt>
          <dd>{format_datetime(app.created_at)}</dd>
        </div>
      </dl>
      {app.status === 'rejected' && app.reject_reason ? <p className="muted">reason: {app.reject_reason}</p> : null}
      {app.media_url ? (
        <div className="app-media">
          {/\.(mp4|webm)$/.test(app.media_url) ? (
            <video src={app.media_url} controls preload="metadata" />
          ) : (
            <img src={app.media_url} alt={`media for ${app.name}`} loading="lazy" />
          )}
        </div>
      ) : null}
      <div className="app-card-actions">
        <button type="button" className="btn" onClick={() => onMessages(app)}>
          messages
        </button>
        {active ? (
          <button type="button" className="btn btn-quiet" onClick={() => onWithdraw(app)}>
            withdraw
          </button>
        ) : null}
      </div>
    </li>
  );
}

export function MyApplicationsPage() {
  const toast = useToast();
  const list = useAsync(() => user_api.applications(), []);
  const [thread, setThread] = useState<UserApplication | null>(null);
  const [leaving, setLeaving] = useState<UserApplication | null>(null);

  return (
    <main className="page">
      <div className="page-head">
        <h1>my applications</h1>
        <Link to="/apply" className="btn">
          new application
        </Link>
      </div>
      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <SkeletonBlock rows={3} height="9rem" />
      ) : list.data.applications.length === 0 ? (
        <EmptyState
          title="no applications yet"
          hint="apply to a category while an event is open"
          action={
            <Link to="/apply" className="btn">
              apply now
            </Link>
          }
        />
      ) : (
        <ul className="app-list">
          {list.data.applications.map((a) => (
            <ApplicationCard key={a.id} app={a} onMessages={setThread} onWithdraw={setLeaving} />
          ))}
        </ul>
      )}
      {thread ? <MessagesDialog target={thread} onClose={() => setThread(null)} /> : null}
      {leaving ? (
        <ConfirmModal
          title="withdraw application"
          message={`withdraw your ${leaving.category_name} application? you can apply again afterwards.`}
          confirm_label="withdraw"
          danger
          onConfirm={async () => {
            await user_api.withdraw(leaving.id);
            toast.push('success', 'application withdrawn');
            list.reload();
          }}
          onClose={() => setLeaving(null)}
        />
      ) : null}
    </main>
  );
}
