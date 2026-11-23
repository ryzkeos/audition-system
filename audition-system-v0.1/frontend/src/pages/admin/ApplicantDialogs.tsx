import { useState } from 'react';
import { admin_api } from '../../api/admin';
import { useAsync } from '../../lib/useAsync';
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
      title={`reject ${target.name}`}
      submit_label="reject"
      danger
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim() === '') throw new Error('a reason is required');
        await admin_api.reject(target.id, reason.trim());
        onDone(`${target.name} was rejected`);
      }}
    >
      <TextAreaField label="reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
    </FormDialog>
  );
}

export function ScoreDialog({ target, onClose, onDone }: DialogProps) {
  const [score, setScore] = useState('');
  return (
    <FormDialog
      title={`enter score for ${target.name}`}
      submit_label="save score"
      onClose={onClose}
      onSubmit={async () => {
        const value = Number(score);
        if (score.trim() === '' || !Number.isInteger(value) || value < 0 || value > 100) {
          throw new Error('score must be a whole number from 0 to 100');
        }
        const result = await admin_api.score(target.id, value);
        onDone(result.auto_approved ? `score saved, ${target.name} was auto approved` : 'score saved');
      }}
    >
      <FloatField label="score (0 to 100)" inputMode="numeric" value={score} onChange={(e) => setScore(e.target.value)} />
    </FormDialog>
  );
}

export function SlotDialog({ target, onClose, onDone }: DialogProps) {
  const [slot, setSlot] = useState('');
  return (
    <FormDialog
      title={`schedule audition for ${target.name}`}
      submit_label="save slot"
      onClose={onClose}
      onSubmit={async () => {
        await admin_api.slot(target.id, slot === '' ? null : slot);
        onDone(slot === '' ? 'slot cleared' : 'slot scheduled');
      }}
    >
      <FloatField label="date and time" type="datetime-local" value={slot} onChange={(e) => setSlot(e.target.value)} />
      <p className="muted">leave empty to clear the slot.</p>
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
      title={`reorder ${target.name}`}
      submit_label="move"
      onClose={onClose}
      onSubmit={async () => {
        const next = Number(value);
        if (!Number.isInteger(next) || next < 1 || next > total) {
          throw new Error(`position must be a whole number from 1 to ${total}`);
        }
        await admin_api.reorder(target.id, next);
        onDone(`${target.name} moved to position ${next}`);
      }}
    >
      <p className="muted">
        currently at position {position} of {total}.
      </p>
      <FloatField label="new position" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
      <div className="stage-tools">
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue('1')}>
          to head
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue(String(Math.max(1, position - 1)))}>
          one up
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onClick={() => setValue(String(Math.min(total, position + 1)))}
        >
          one down
        </button>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => setValue(String(total))}>
          to tail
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
  const categories = useAsync(() => admin_api.categories(), []);
  const stages = useAsync(() => admin_api.board(category_id), [category_id]);

  const choices = (stages.data ?? []).filter((s) => s.id !== current_stage_id);
  const chosen = stage_id ?? choices[0]?.id ?? null;

  return (
    <FormDialog
      title={`move ${target.name}`}
      submit_label="move to tail"
      onClose={onClose}
      onSubmit={async () => {
        if (chosen === null) throw new Error('pick a target stage');
        await admin_api.move(target.id, chosen);
        onDone(`${target.name} moved`);
      }}
    >
      {categories.loading && !categories.data ? (
        <SkeletonBlock rows={2} height="2.75rem" />
      ) : (
        <>
          <SelectField
            label="category"
            value={category_id}
            options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))}
            onChange={(e) => {
              setCategoryId(Number(e.target.value));
              setStageId(null);
            }}
          />
          <SelectField
            label="stage"
            value={chosen ?? ''}
            disabled={choices.length === 0}
            options={
              choices.length === 0
                ? [{ value: '', label: stages.loading ? 'loading' : 'no other stages' }]
                : choices.map((s) => ({ value: s.id, label: `${s.position}. ${s.name}` }))
            }
            onChange={(e) => setStageId(Number(e.target.value))}
          />
        </>
      )}
      <p className="muted">the applicant is relinked to the tail of the target stage.</p>
    </FormDialog>
  );
}

export function NoteDialog({ target, onClose, onDone }: DialogProps) {
  const [body, setBody] = useState('');
  return (
    <FormDialog
      title={`private note on ${target.name}`}
      submit_label="save note"
      onClose={onClose}
      onSubmit={async () => {
        if (body.trim() === '') throw new Error('write something first');
        await admin_api.add_note(target.id, body.trim());
        onDone('note saved');
      }}
    >
      <TextAreaField label="note (admins only)" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
    </FormDialog>
  );
}

export function MessageDialog({ target, onClose, onDone }: DialogProps) {
  const [body, setBody] = useState('');
  return (
    <FormDialog
      title={`message ${target.name}`}
      submit_label="send"
      onClose={onClose}
      onSubmit={async () => {
        if (body.trim() === '') throw new Error('write a message first');
        await admin_api.send_message(target.id, body.trim());
        onDone('message sent');
      }}
    >
      <TextAreaField label="message" value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} />
    </FormDialog>
  );
}
