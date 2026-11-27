import { useState, type FormEvent } from 'react';
import { admin_api } from '../../api/admin';
import { action_label, format_datetime, format_score, title_case } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { age_from } from '../../lib/age';
import { Avatar, FlagMark, StatusBadge, TalentMedia } from '../../ui/Bits';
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
          <header className="detail-head">
            <Avatar name={applicant.name} url={applicant.avatar_url} size="lg" />
            <div className="detail-head-text">
              <strong className="ellipsis" title={applicant.name}>
                {applicant.name}
              </strong>
              <span className="muted ellipsis" title={applicant.talent}>
                {applicant.talent}
              </span>
              <span className="muted ellipsis" title={`${applicant.event_name} / ${applicant.category_name} / ${applicant.stage_name}`}>
                {applicant.event_name} / {applicant.category_name} / {applicant.stage_name}
              </span>
            </div>
            <div className="queue-badges">
              <StatusBadge status={applicant.status} />
              <FlagMark flagged={applicant.is_flagged === 1} />
            </div>
          </header>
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
            <div className="queue-grid">
              <section className="queue-media" aria-label="Talent Entry">
                <h3>Talent Entry</h3>
                <div className="queue-frame">
                  <TalentMedia url={applicant.media_url} name={applicant.name} />
                </div>
                {applicant.reason ? (
                  <div>
                    <h3>Why They Want to Join</h3>
                    <p className="event-desc reason" tabIndex={0}>
                      {applicant.reason}
                    </p>
                  </div>
                ) : null}
              </section>
              <dl className="detail-grid">
                <div>
                  <dt>Email</dt>
                  <dd className="ellipsis" title={applicant.email}>
                    {applicant.email}
                  </dd>
                </div>
                <div>
                  <dt>Phone</dt>
                  <dd>{applicant.phone ?? 'Not Provided'}</dd>
                </div>
                <div>
                  <dt>Age</dt>
                  <dd>{applicant.birthdate ? (age_from(applicant.birthdate) ?? 'Not Provided') : 'Not Provided'}</dd>
                </div>
                <div>
                  <dt>Gender</dt>
                  <dd>{applicant.gender ? title_case(applicant.gender) : 'Not Provided'}</dd>
                </div>
                <div>
                  <dt>Score</dt>
                  <dd>{format_score(applicant.score)}</dd>
                </div>
                <div>
                  <dt>Audition Slot</dt>
                  <dd>{applicant.audition_slot ? format_datetime(applicant.audition_slot) : 'Not Scheduled'}</dd>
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
              </dl>
            </div>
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
