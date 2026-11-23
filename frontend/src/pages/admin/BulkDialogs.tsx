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
      title={`reject ${ids.length} applicants`}
      submit_label="reject all"
      danger
      onClose={onClose}
      onSubmit={async () => {
        if (reason.trim() === '') throw new Error('a reason is required');
        await admin_api.bulk({ ids, action: 'reject', reason: reason.trim() });
        onDone(`${ids.length} applicants rejected`);
      }}
    >
      <TextAreaField label="reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
      <p className="muted">all changes are applied together. if one fails, none are saved.</p>
    </FormDialog>
  );
}

export function BulkMoveDialog({ ids, stages, onClose, onDone }: BulkProps & { stages: Stage[] }) {
  const [stage_id, setStageId] = useState(stages[0]?.id ?? 0);
  return (
    <FormDialog
      title={`move ${ids.length} applicants`}
      submit_label="move to tail"
      onClose={onClose}
      onSubmit={async () => {
        await admin_api.bulk({ ids, action: 'move', target_stage_id: stage_id });
        onDone(`${ids.length} applicants moved`);
      }}
    >
      <SelectField
        label="target stage"
        value={stage_id}
        options={stages.map((s) => ({ value: s.id, label: `${s.position}. ${s.name}` }))}
        onChange={(e) => setStageId(Number(e.target.value))}
      />
      <p className="muted">applicants already in the target stage cause the move to fail, so select only others.</p>
    </FormDialog>
  );
}
