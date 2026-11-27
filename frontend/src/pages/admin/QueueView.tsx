import { useEffect, useState } from 'react';
import { admin_api } from '../../api/admin';
import type { AdminApplicant, Card, Stage } from '../../api/types';
import { age_from } from '../../lib/age';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { Avatar, FlagMark, StatusBadge, TalentMedia } from '../../ui/Bits';
import { DateTimeField } from '../../ui/DateTimeField';
import { FloatField } from '../../ui/FloatField';
import { Icon } from '../../ui/Icon';
import { Modal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { RejectDialog } from './ApplicantDialogs';

interface QueueViewProps {
  stage: Stage;
  next_stage: Stage | null;
  onClose: () => void;
  onChanged: () => void;
}

async function load_queue(stage_id: number): Promise<Card[]> {
  const items: Card[] = [];
  let page = 1;
  for (;;) {
    const result = await admin_api.stage_cards(stage_id, { page, page_size: 100 });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) break;
    page += 1;
  }
  return items.filter((c) => c.status === 'pending' || c.status === 'approved');
}

function today_local(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

type StepState = 'done' | 'current' | 'todo';

function steps_for(a: AdminApplicant, passed: boolean): Array<{ label: string; state: StepState }> {
  const approved = a.status === 'approved';
  const scheduled = approved && a.audition_slot !== null;
  const scored = approved && a.score !== null;
  const flags = [approved, scheduled, scored, false];
  const labels = ['Approve', 'Schedule', 'Score', 'Advance'];
  const first_open = flags.findIndex((f) => !f);
  return labels.map((label, i) => ({
    label: label === 'Advance' && scored && passed ? 'Advance' : label,
    state: flags[i] ? 'done' : i === first_open ? 'current' : 'todo',
  }));
}

export function QueueView({ stage, next_stage, onClose, onChanged }: QueueViewProps) {
  const toast = useToast();
  const [version, setVersion] = useState(0);
  const [index, setIndex] = useState(0);
  const [slot, setSlot] = useState('');
  const [score, setScore] = useState('');
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const queue = useAsync(() => load_queue(stage.id), [stage.id, version]);
  const items = queue.data ?? [];
  const current = items[Math.min(index, Math.max(0, items.length - 1))];

  const detail = useAsync(
    () => (current ? admin_api.applicant(current.id) : Promise.resolve(null)),
    [current?.id, version],
  );
  const applicant = detail.data?.applicant ?? null;

  useEffect(() => {
    if (index > 0 && index >= items.length) setIndex(Math.max(0, items.length - 1));
  }, [items.length, index]);

  useEffect(() => {
    setSlot(applicant?.audition_slot ?? '');
    setScore(applicant?.score === null || applicant?.score === undefined ? '' : String(applicant.score));
  }, [applicant?.id, applicant?.audition_slot, applicant?.score]);

  function refresh() {
    setVersion((v) => v + 1);
    onChanged();
  }

  async function act(action: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    try {
      await action();
      toast.push('success', message);
      refresh();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    } finally {
      setBusy(false);
    }
  }

  const approved = applicant?.status === 'approved';
  const slot_reached = applicant?.audition_slot ? applicant.audition_slot.slice(0, 10) <= today_local() : false;
  const score_value = Number(score);
  const score_valid = score.trim() !== '' && Number.isInteger(score_value) && score_value >= 0 && score_value <= 100;
  const passed = applicant?.score !== null && applicant?.score !== undefined && applicant.score >= stage.pass_score;
  const can_advance = approved && passed && next_stage !== null;
  const age = applicant?.birthdate ? age_from(applicant.birthdate) : null;

  return (
    <>
      <Modal
        title={`Queue, ${stage.name}`}
        onClose={onClose}
        wide
        footer={
          <>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={index <= 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
            >
              <Icon name="chevron-left" /> Previous
            </button>
            <span className="queue-count" aria-live="polite">
              {items.length === 0 ? '0 of 0' : `${Math.min(index, items.length - 1) + 1} of ${items.length}`}
            </span>
            <button
              type="button"
              className="btn btn-quiet"
              disabled={index >= items.length - 1}
              onClick={() => setIndex((i) => Math.min(items.length - 1, i + 1))}
            >
              Next <Icon name="chevron-right" />
            </button>
          </>
        }
      >
        {queue.error && !queue.data ? (
          <ErrorState message={queue.error} onRetry={queue.reload} />
        ) : !queue.data ? (
          <SkeletonBlock rows={4} height="3rem" />
        ) : items.length === 0 ? (
          <EmptyState title="Queue Is Empty" hint="No Pending or Approved Applicants in This Stage" />
        ) : detail.error && !applicant ? (
          <ErrorState message={detail.error} onRetry={detail.reload} />
        ) : !applicant ? (
          <SkeletonBlock rows={4} height="3rem" />
        ) : (
          <div className="queue">
            <ol className="queue-steps" aria-label="Queue Steps">
              {steps_for(applicant, passed).map((s, i) => (
                <li key={s.label} data-state={s.state}>
                  <span className="queue-step-dot">{s.state === 'done' ? <Icon name="check" size={12} /> : i + 1}</span>
                  {s.label}
                </li>
              ))}
            </ol>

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

              <section className="queue-info" aria-label="Applicant Details">
                <div className="queue-who">
                  <Avatar name={applicant.name} url={applicant.avatar_url} size="lg" />
                  <div className="queue-who-text">
                    <strong className="ellipsis" title={applicant.name}>
                      {applicant.name}
                    </strong>
                    <span className="muted ellipsis" title={applicant.talent}>
                      {applicant.talent}
                    </span>
                    <div className="queue-badges">
                      <StatusBadge status={applicant.status} />
                      <FlagMark flagged={applicant.is_flagged === 1} />
                    </div>
                  </div>
                </div>

                <dl className="detail-grid">
                  <div>
                    <dt>Category</dt>
                    <dd>{applicant.category_name}</dd>
                  </div>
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
                    <dd>{age === null ? 'Not Provided' : age}</dd>
                  </div>
                  <div>
                    <dt>Audition Date</dt>
                    <dd>{applicant.audition_slot ? format_datetime(applicant.audition_slot) : 'Not Scheduled'}</dd>
                  </div>
                  <div>
                    <dt>Score</dt>
                    <dd>
                      {format_score(applicant.score)} / Pass {stage.pass_score}
                    </dd>
                  </div>
                </dl>

                <div className="queue-actions">
                  <div className="queue-block">
                    <h3>1. Approve</h3>
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || approved}
                        onClick={() => void act(() => admin_api.approve(applicant.id), `${applicant.name} approved`)}
                      >
                        {approved ? 'Approved' : 'Approve'}
                      </button>
                      <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setRejecting(true)}>
                        Reject
                      </button>
                    </div>
                  </div>

                  <div className="queue-block" data-locked={approved ? undefined : 'true'}>
                    <h3>2. Schedule Physical Audition</h3>
                    <DateTimeField label="Audition" value={slot} onChange={setSlot} />
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || !approved || slot === ''}
                        onClick={() => void act(() => admin_api.slot(applicant.id, slot), 'Audition Scheduled')}
                      >
                        Save Schedule
                      </button>
                    </div>
                    {!approved ? <p className="muted">Approve the Applicant to Schedule.</p> : null}
                  </div>

                  <div className="queue-block" data-locked={approved && slot_reached ? undefined : 'true'}>
                    <h3>3. Score After the Audition</h3>
                    <FloatField
                      label="Score (0 to 100)"
                      inputMode="numeric"
                      value={score}
                      disabled={!approved || !slot_reached}
                      onChange={(e) => setScore(e.target.value)}
                    />
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || !approved || !slot_reached || !score_valid}
                        onClick={() => void act(() => admin_api.score(applicant.id, score_value), 'Score Saved')}
                      >
                        Save Score
                      </button>
                    </div>
                    {approved && !applicant.audition_slot ? <p className="muted">Schedule the Audition First.</p> : null}
                    {approved && applicant.audition_slot && !slot_reached ? (
                      <p className="muted">Scoring Opens on the Audition Date.</p>
                    ) : null}
                  </div>

                  <div className="queue-block" data-locked={can_advance ? undefined : 'true'}>
                    <h3>4. Move to Next Stage</h3>
                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy || !can_advance}
                        onClick={() =>
                          void act(() => admin_api.advance(applicant.id), `${applicant.name} Moved to ${next_stage?.name ?? ''}`)
                        }
                      >
                        {next_stage ? `Advance to ${next_stage.name}` : 'Last Stage'}
                      </button>
                    </div>
                    {applicant.score !== null && !passed ? (
                      <p className="muted">Score Is Below the Pass Score of {stage.pass_score}.</p>
                    ) : null}
                  </div>
                </div>
              </section>
            </div>
          </div>
        )}
      </Modal>
      {rejecting && applicant ? (
        <RejectDialog
          target={{ id: applicant.id, name: applicant.name }}
          onClose={() => setRejecting(false)}
          onDone={(message) => {
            toast.push('success', message);
            refresh();
          }}
        />
      ) : null}
    </>
  );
}
