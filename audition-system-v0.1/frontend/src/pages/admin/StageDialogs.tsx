import { useState } from 'react';
import { admin_api } from '../../api/admin';
import type { Stage } from '../../api/types';
import { FloatField } from '../../ui/FloatField';
import { FormDialog } from '../../ui/FormDialog';

interface StageFormProps {
  category_id: number;
  stage?: Stage;
  onClose: () => void;
  onDone: (message: string) => void;
}

export function StageFormDialog({ category_id, stage, onClose, onDone }: StageFormProps) {
  const [name, setName] = useState(stage?.name ?? '');
  const [quota, setQuota] = useState(String(stage?.quota ?? 5));
  const [pass_score, setPassScore] = useState(String(stage?.pass_score ?? 70));

  return (
    <FormDialog
      title={stage ? `Edit ${stage.name}` : 'Add Stage'}
      submit_label={stage ? 'Save Stage' : 'Add to Tail'}
      onClose={onClose}
      onSubmit={async () => {
        const quota_value = Number(quota);
        const pass_value = Number(pass_score);
        if (name.trim() === '') throw new Error('Stage Name Is Required');
        if (!Number.isInteger(quota_value) || quota_value < 0) throw new Error('Quota Must Be a Whole Number, 0 or More');
        if (!Number.isInteger(pass_value) || pass_value < 0 || pass_value > 100) {
          throw new Error('Pass Score Must Be a Whole Number From 0 to 100');
        }
        const body = { name: name.trim(), quota: quota_value, pass_score: pass_value };
        if (stage) await admin_api.update_stage(stage.id, body);
        else await admin_api.create_stage(category_id, body);
        onDone(stage ? 'Stage Saved' : 'Stage Added');
      }}
    >
      <FloatField label="Stage Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      <FloatField label="Quota (Approved Slots)" inputMode="numeric" value={quota} onChange={(e) => setQuota(e.target.value)} />
      <FloatField label="Pass Score (0 to 100)" inputMode="numeric" value={pass_score} onChange={(e) => setPassScore(e.target.value)} />
    </FormDialog>
  );
}
