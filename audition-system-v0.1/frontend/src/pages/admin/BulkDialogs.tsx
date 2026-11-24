import { useState } from 'react';
import { admin_api } from '../../api/admin';
import type { Stage } from '../../api/types';
import { SelectField, TextAreaField } from '../../ui/Fields';
import { FormDialog } from '../../ui/FormDialog';

interface BulkProps {
  ids: number[];
  onClose: () => void;
  onDone: (message: string) => void;
}

export function BulkRejectDialog({ ids, onClose, onDone }: BulkProps) {
  const [reason, setReason] = useState('');
  return (
    <FormDialog
      title={`Reject ${ids.length} Applicants`}
      submit_label="Reject All"
      danger
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim() === '') throw new Error('A Reason Is Required');
        await admin_api.bulk({ ids, action: 'reject', reason: reason.trim() });
        onDone(`${ids.length} applicants rejected`);
      }}
    >
      <TextAreaField label="Reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      <p className="muted">All Changes Are Applied Together. If One Fails, None Are Saved.</p>
    </FormDialog>
  );
}

export function BulkMoveDialog({ ids, stages, onClose, onDone }: BulkProps & { stages: Stage[] }) {
  const [stage_id, setStageId] = useState(stages[0]?.id ?? 0);
  return (
    <FormDialog
      title={`Move ${ids.length} Applicants`}
      submit_label="Move to Tail"
      onClose={onClose}
      onSubmit={async () => {
        await admin_api.bulk({ ids, action: 'move', target_stage_id: stage_id });
        onDone(`${ids.length} applicants moved`);
      }}
    >
      <SelectField
        label="Target Stage"
        value={stage_id}
        options={stages.map((s) => ({ value: s.id, label: `${s.position}. ${s.name}` }))}
        onChange={(e) => setStageId(Number(e.target.value))}
      />
      <p className="muted">Applicants Already in the Target Stage Cause the Move to Fail, So Select Only Others.</p>
    </FormDialog>
  );
}
