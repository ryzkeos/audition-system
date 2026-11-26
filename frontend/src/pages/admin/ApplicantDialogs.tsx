import { useState } from 'react';
import { admin_api } from '../../api/admin';
import { useAsync } from '../../lib/useAsync';
import { useCatalog } from '../../lib/useCatalog';
import { FloatField } from '../../ui/FloatField';
import { SelectField, TextAreaField } from '../../ui/Fields';
import { FormDialog } from '../../ui/FormDialog';
import { SkeletonBlock } from '../../ui/States';

export interface Target {
  id: number;
  name: string;
}

interface DialogProps {
  target: Target;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function RejectDialog({ target, onClose, onDone }: DialogProps) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      title={`Reject ${target.name}`}
      submit_label="Reject"
      danger
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim() === '') throw new Error('A Reason Is Required');
        await admin_api.reject(target.id, reason.trim());
        onDone(`${target.name} was rejected`);
      }}
    >
      <TextAreaField label="Reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
    </FormDialog>
  );
}

export function ScoreDialog({ target, onClose, onDone }: DialogProps) {
  const [score, setScore] = useState('');
  return (
    <FormDialog
      title={`Enter Score for ${target.name}`}
      submit_label="Save Score"
      onClose={onClose}
      onSubmit={async () => {
        const value = Number(score);
        if (score.trim() === '' || !Number.isInteger(value) || value < 0 || value > 100) {
          throw new Error('Score Must Be a Whole Number From 0 to 100');
        }
        const result = await admin_api.score(target.id, value);
        onDone(result.auto_approved ? `Score Saved, ${target.name} Was Auto Approved` : 'Score Saved');
      }}
    >
      <FloatField label="Score (0 to 100)" inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} />
    </FormDialog>
  );
}

export function SlotDialog({ target, onClose, onDone }: DialogProps) {
  const [slot, setSlot] = useState('');
  return (
    <FormDialog
      title={`Schedule Audition for ${target.name}`}
      submit_label="Save Slot"
      onClose={onClose}
      onSubmit={async () => {
        await admin_api.slot(target.id, slot === '' ? null : slot);
        onDone(slot === '' ? 'Slot Cleared' : 'Slot Scheduled');
      }}
    >
      <FloatField label="Date and Time" type="datetime-local" value={slot} onChange={(e) => setSlot(e.target.value)} />
      <p className="muted">Leave Empty to Clear the Slot.</p>
    </FormDialog>
  );
}

export function ReorderDialog({
  target,
  total,
  position,
  onClose,
  onDone,
}: DialogProps & { total: number; position: number }) {
  const [value, setValue] = useState(String(position));
  return (
    <FormDialog
      title={`Reorder ${target.name}`}
      submit_label="Move"
      onClose={onClose}
      onSubmit={async () => {
        const next = Number(value);
        if (!Number.isInteger(next) || next < 1 || next > total) {
          throw new Error(`Position Must Be a Whole Number From 1 to ${total}`);
        }
        await admin_api.reorder(target.id, next);
        onDone(`${target.name} moved to position ${next}`);
      }}
    >
      <p className="muted">
        Currently at Position {position} of {total}.
      </p>
      <FloatField label="New Position" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="btn-row">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue('1')}>
          To Head
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue(String(Math.max(1, position - 1)))}>
          One Up
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => setValue(String(Math.min(total, position + 1)))}
        >
          One Down
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue(String(total))}>
          To Tail
        </button>
      </div>
    </FormDialog>
  );
}

export function MoveDialog({
  target,
  current_stage_id,
  current_category_id,
  onClose,
  onDone,
}: DialogProps & { current_stage_id: number; current_category_id: number }) {
  const [category_id, setCategoryId] = useState(current_category_id);
  const [stage_id, setStageId] = useState<number | null>(null);
  const catalog = useCatalog();
  const stages = useAsync(() => admin_api.board(category_id), [category_id]);

  const choices = (stages.data ?? []).filter((s) => s.id !== current_stage_id);
  const chosen = stage_id ?? choices[0]?.id ?? null;

  return (
    <FormDialog
      title={`Move ${target.name}`}
      submit_label="Move to Tail"
      onClose={onClose}
      onSubmit={async () => {
        if (chosen === null) throw new Error('Pick a Target Stage');
        await admin_api.move(target.id, chosen);
        onDone(`${target.name} moved`);
      }}
    >
      {catalog.loading ? (
        <SkeletonBlock rows={2} height="2.75rem" />
      ) : (
        <>
          <SelectField
            label="Category"
            value={category_id}
            options={catalog.categories.map((c) => ({ value: c.id, label: `${catalog.event_name(c.event_id)}: ${c.name}` }))}
            onChange={(e) => {
              setCategoryId(Number(e.target.value));
              setStageId(null);
            }}
          />
          <SelectField
            label="Stage"
            value={chosen ?? ''}
            disabled={choices.length === 0}
            options={
              choices.length === 0
                ? [{ value: '', label: stages.loading ? 'Loading' : 'No Other Stages' }]
                : choices.map((s) => ({ value: s.id, label: `${s.position}. ${s.name}` }))
            }
            onChange={(e) => setStageId(Number(e.target.value))}
          />
        </>
      )}
      <p className="muted">The Applicant Is Relinked to the Tail of the Target Stage.</p>
    </FormDialog>
  );
}

export function NoteDialog({ target, onClose, onDone }: DialogProps) {
  const [body, setBody] = useState('');
  return (
    <FormDialog
      title={`Private Note on ${target.name}`}
      submit_label="Save Note"
      onClose={onClose}
      onSubmit={async () => {
        if (body.trim() === '') throw new Error('Write Something First');
        await admin_api.add_note(target.id, body.trim());
        onDone('Note Saved');
      }}
    >
      <TextAreaField label="Note (Admins Only)" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
    </FormDialog>
  );
}

export function MessageDialog({ target, onClose, onDone }: DialogProps) {
  const [body, setBody] = useState('');
  return (
    <FormDialog
      title={`Message ${target.name}`}
      submit_label="Send"
      onClose={onClose}
      onSubmit={async () => {
        if (body.trim() === '') throw new Error('Write a Message First');
        await admin_api.send_message(target.id, body.trim());
        onDone('Message Sent');
      }}
    >
      <TextAreaField label="Message" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
    </FormDialog>
  );
}
