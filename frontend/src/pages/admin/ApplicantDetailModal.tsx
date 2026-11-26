import { useState, type FormEvent } from 'react';
import { admin_api } from '../../api/admin';
import { action_label, format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { Avatar, FlagMark, StatusBadge } from '../../ui/Bits';
import { TextAreaField } from '../../ui/Fields';
import { Modal } from '../../ui/Modal';
import { ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

type Tab = 'details' | 'notes' | 'messages' | 'history';
const TABS: Tab[] = ['details', 'notes', 'messages', 'history'];
const TAB_LABEL: Record<Tab, string> = { details: 'Details', notes: 'Notes', messages: 'Messages', history: 'History' };

export function ApplicantDetailModal({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const detail = useAsync(() => admin_api.applicant(id), [id]);
  const [tab, setTab] = useState<Tab>('details');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || text.trim() === '') return;
    setBusy(true);
    try {
      if (tab === 'notes') await admin_api.add_note(id, text.trim());
      else await admin_api.send_message(id, text.trim());
      setText('');
      detail.reload();
      onChanged();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    } finally {
      setBusy(false);
    }
  }

  const data = detail.data;
  const applicant = data?.applicant;

  return (
    <Modal title={applicant ? applicant.name : 'Applicant Details'} onClose={onClose} wide>
      {detail.error && !data ? (
        <ErrorState message={detail.error} onRetry={detail.reload} />
      ) : !data || !applicant ? (
        <SkeletonBlock rows={4} />
      ) : (
        <>
          <div className="stage-title">
            <div className="stage-tools">
              <Avatar name={applicant.name} url={applicant.media_url} />
              <StatusBadge status={applicant.status} />
              <FlagMark flagged={applicant.is_flagged === 1} />
            </div>
            <span className="muted ellipsis" title={`${applicant.event_name} / ${applicant.category_name} / ${applicant.stage_name}`}>
              {applicant.event_name} / {applicant.category_name} / {applicant.stage_name}
            </span>
          </div>
          {applicant.reason ? (
            <p className="event-desc reason" tabIndex={0}>
              {applicant.reason}
            </p>
          ) : null}
          <div className="tabs" role="tablist" aria-label="Applicant Sections">
            {TABS.map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                className="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
              >
                {TAB_LABEL[t]}
              </button>
            ))}
          </div>

          {tab === 'details' ? (
            <dl className="detail-grid">
              <div>
                <dt>Email</dt>
                <dd>{applicant.email}</dd>
              </div>
              <div>
                <dt>Talent</dt>
                <dd>{applicant.talent}</dd>
              </div>
              <div>
                <dt>Score</dt>
                <dd>{format_score(applicant.score)}</dd>
              </div>
              <div>
                <dt>Audition Slot</dt>
                <dd>{format_datetime(applicant.audition_slot)}</dd>
              </div>
              <div>
                <dt>Applied</dt>
                <dd>{format_datetime(applicant.created_at)}</dd>
              </div>
              {applicant.reject_reason ? (
                <div>
                  <dt>Reject Reason</dt>
                  <dd>{applicant.reject_reason}</dd>
                </div>
              ) : null}
              {applicant.media_url ? (
                <div>
                  <dt>Media</dt>
                  <dd>
                    <a href={applicant.media_url} target="_blank" rel="noreferrer">
                      Open Uploaded File
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {tab === 'notes' || tab === 'messages' ? (
            <>
              <div className="thread" aria-live="polite">
                {tab === 'notes'
                  ? data.notes.map((n) => (
                      <div key={n.id} className="bubble">
                        <p>{n.body}</p>
                        <span className="muted">
                          {n.admin_email}, {format_datetime(n.created_at)}
                        </span>
                      </div>
                    ))
                  : data.messages.map((m) => (
                      <div key={m.id} className="bubble" data-role={m.sender_role}>
                        <p>{m.body}</p>
                        <span className="muted">
                          {m.sender_role === 'admin' ? 'Judge' : 'Applicant'}, {format_datetime(m.created_at)}
                        </span>
                      </div>
                    ))}
                {(tab === 'notes' ? data.notes : data.messages).length === 0 ? (
                  <p className="muted">Nothing Here Yet.</p>
                ) : null}
              </div>
              <form className="form" onSubmit={submit} noValidate>
                <TextAreaField
                  label={tab === 'notes' ? 'New Private Note' : 'Reply to Applicant'}
                  value={text}
                  maxLength={2000}
                  onChange={(e) => setText(e.target.value)}
                />
                <button type="submit" className="btn" disabled={busy || text.trim() === ''}>
                  {busy ? 'Please Wait' : tab === 'notes' ? 'Add Note' : 'Send Message'}
                </button>
              </form>
            </>
          ) : null}

          {tab === 'history' ? (
            data.history.length === 0 ? (
              <p className="muted">No History Yet.</p>
            ) : (
              <ul className="notice-list">
                {data.history.map((h) => (
                  <li key={h.id} className="notice-item">
                    <strong>{action_label(h.action)}</strong>
                    <span className="muted">
                      {h.actor_email ?? 'System'}, {format_datetime(h.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : null}
        </>
      )}
    </Modal>
  );
}
