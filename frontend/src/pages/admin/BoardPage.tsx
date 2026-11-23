import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { admin_api } from '../../api/admin';
import type { Card, Stage, Status } from '../../api/types';
import { useAsync } from '../../lib/useAsync';
import { FloatField } from '../../ui/FloatField';
import { SelectField } from '../../ui/Fields';
import { Icon } from '../../ui/Icon';
import { ConfirmModal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { ApplicantDetailModal } from './ApplicantDetailModal';
import {
  MessageDialog,
  MoveDialog,
  NoteDialog,
  RejectDialog,
  ReorderDialog,
  ScoreDialog,
  SlotDialog,
} from './ApplicantDialogs';
import { BulkMoveDialog, BulkRejectDialog } from './BulkDialogs';
import { StageColumn } from './StageColumn';
import { StageFormDialog } from './StageDialogs';

type DialogKind = 'reject' | 'reorder' | 'move' | 'score' | 'note' | 'slot' | 'message';

interface Picked {
  card: Card;
  stage: Stage;
}

function use_debounced(value: string, delay: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function ChainStrip({ stages }: { stages: Stage[] }) {
  return (
    <ol className="chain" aria-label="Stage Linked List, Head to Tail">
      <li className="chain-null">Head</li>
      {stages.map((stage) => (
        <li key={stage.id} className="chain-item" style={{ display: 'contents' }}>
          <span className="chain-link" aria-hidden="true">
            <Icon name="arrow-right" size={16} />
          </span>
          <span className="chain-node">
            <span className="chain-pos">{stage.position}</span>
            <span>
              <strong>{stage.name}</strong>
              <br />
              <span className="chain-null">
                #{stage.id} Prev {stage.prev_id === null ? 'Null' : `#${stage.prev_id}`} Next{' '}
                {stage.next_id === null ? 'Null' : `#${stage.next_id}`}
              </span>
            </span>
          </span>
        </li>
      ))}
      <li style={{ display: 'contents' }}>
        <span className="chain-link" aria-hidden="true">
          <Icon name="arrow-right" size={16} />
        </span>
        <span className="chain-null">Tail</span>
      </li>
    </ol>
  );
}

export function BoardPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const categories = useAsync(() => admin_api.categories(), []);
  const events = useAsync(() => admin_api.events(), []);

  const requested = Number(params.get('category')) || 0;
  const category_id = requested || categories.data?.[0]?.id || 0;
  const board = useAsync(
    () => (category_id ? admin_api.board(category_id) : Promise.resolve([] as Stage[])),
    [category_id],
  );

  const [version, setVersion] = useState(0);
  const [status, setStatus] = useState<Status | ''>('');
  const [q_input, setQInput] = useState('');
  const q = use_debounced(q_input, 300);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [picked, setPicked] = useState<Picked | null>(null);
  const [dialog, setDialog] = useState<{ kind: DialogKind; picked: Picked } | null>(null);
  const [detail_id, setDetailId] = useState<number | null>(null);
  const [stage_form, setStageForm] = useState<{ stage?: Stage } | null>(null);
  const [stage_delete, setStageDelete] = useState<Stage | null>(null);
  const [bulk, setBulk] = useState<'reject' | 'move' | null>(null);

  function refresh() {
    board.reload();
    setVersion((v) => v + 1);
  }

  function done(message: string) {
    toast.push('success', message);
    refresh();
  }

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      done(message);
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    }
  }

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function pick_action(key: string) {
    if (!picked) return;
    const { card } = picked;
    setPicked(null);
    if (key === 'details') setDetailId(card.id);
    else if (key === 'approve') void run(() => admin_api.approve(card.id), `${card.name} approved`);
    else if (key === 'callback') void run(() => admin_api.call_back(card.id), `${card.name} called back`);
    else if (key === 'flag') {
      void run(() => admin_api.flag(card.id, !card.is_flagged), card.is_flagged ? 'Flag Removed' : 'Applicant Flagged');
    } else setDialog({ kind: key as DialogKind, picked });
  }

  const stages = board.data ?? [];
  const selected_ids = [...selected];

  async function bulk_simple(action: 'approve' | 'flag', flagged?: boolean) {
    try {
      const result = await admin_api.bulk({ ids: selected_ids, action, flagged });
      setSelected(new Set());
      done(`${result.processed} applicants updated`);
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    }
  }

  function actions_for(card: Card): MenuAction[] {
    const withdrawn = card.status === 'withdrawn';
    return [
      { key: 'details', label: 'View Details' },
      { key: 'reorder', label: 'Reorder in Stage' },
      { key: 'approve', label: 'Approve', disabled: withdrawn || card.status === 'approved' },
      { key: 'reject', label: 'Reject', danger: true, disabled: withdrawn || card.status === 'rejected' },
      ...(card.status === 'rejected' ? [{ key: 'callback', label: 'Call Back to Pending' }] : []),
      { key: 'move', label: 'Move to Another Stage' },
      { key: 'score', label: 'Enter Score', disabled: withdrawn },
      { key: 'note', label: 'Add Private Note' },
      { key: 'slot', label: 'Schedule Audition Slot', disabled: withdrawn },
      { key: 'flag', label: card.is_flagged ? 'Remove Flag' : 'Flag Applicant' },
      { key: 'message', label: 'Message Applicant' },
    ];
  }

  const current_category = categories.data?.find((c) => c.id === category_id);
  const event_name = events.data?.find((e) => e.id === current_category?.event_id)?.name;

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>Stage Board</h1>
        <button
          type="button"
          className="btn"
          disabled={!category_id}
          onClick={() => setStageForm({})}
        >
          <Icon name="plus" /> Add Stage
        </button>
      </div>

      {categories.error && !categories.data ? (
        <ErrorState message={categories.error} onRetry={categories.reload} />
      ) : !categories.data ? (
        <SkeletonBlock rows={2} />
      ) : categories.data.length === 0 ? (
        <EmptyState title="No Talent Categories Yet" hint="Create an Event and a Category on the Events Page First" />
      ) : (
        <>
          <div className="toolbar">
            <SelectField
              label="Talent Category"
              value={category_id}
              options={categories.data.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(e) => {
                setParams({ category: e.target.value });
                setSelected(new Set());
              }}
            />
            <SelectField
              label="Status"
              value={status}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
                { value: 'withdrawn', label: 'Withdrawn' },
              ]}
              onChange={(e) => setStatus(e.target.value as Status | '')}
            />
            <FloatField label="Search Name or Talent" type="search" value={q_input} onChange={(e) => setQInput(e.target.value)} />
          </div>
          {event_name ? <p className="muted">Event: {event_name}</p> : null}

          {board.error && !board.data ? (
            <ErrorState message={board.error} onRetry={board.reload} />
          ) : !board.data ? (
            <SkeletonBlock rows={3} height="6rem" />
          ) : stages.length === 0 ? (
            <EmptyState
              title="No Stages in This Category"
              hint="Stages Group Applicants Inside a Category"
              action={
                <button type="button" className="btn" onClick={() => setStageForm({})}>
                  Add the First Stage
                </button>
              }
            />
          ) : (
            <>
              <ChainStrip stages={stages} />
              <div className="board">
                {stages.map((stage, index) => (
                  <StageColumn
                    key={stage.id}
                    stage={stage}
                    is_first={index === 0}
                    is_last={index === stages.length - 1}
                    version={version}
                    status={status}
                    q={q}
                    selected={selected}
                    onToggle={toggle}
                    onOpen={(card) => setPicked({ card, stage })}
                    onReorder={(card_id, position) =>
                      void run(() => admin_api.reorder(card_id, position), `Moved to Position ${position}`)
                    }
                    onEdit={(s) => setStageForm({ stage: s })}
                    onDelete={setStageDelete}
                    onShift={(s, direction) =>
                      void run(() => admin_api.reorder_stage(s.id, s.position + direction), `${s.name} moved`)
                    }
                  />
                ))}
              </div>
            </>
          )}

          {selected.size > 0 ? (
            <div className="bulk-bar" role="region" aria-label="Bulk Actions">
              <strong>{selected.size} Selected</strong>
              <button type="button" className="btn btn-sm" onClick={() => void bulk_simple('approve')}>
                Approve
              </button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setBulk('reject')}>
                Reject
              </button>
              <button type="button" className="btn btn-sm btn-quiet" onClick={() => setBulk('move')}>
                Move
              </button>
              <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk_simple('flag', true)}>
                Flag
              </button>
              <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk_simple('flag', false)}>
                Unflag
              </button>
              <button type="button" className="btn btn-sm btn-quiet" onClick={() => setSelected(new Set())}>
                Clear
              </button>
            </div>
          ) : null}
        </>
      )}

      {picked ? (
        <ActionMenu
          title={picked.card.name}
          actions={actions_for(picked.card)}
          onPick={pick_action}
          onClose={() => setPicked(null)}
        />
      ) : null}

      {dialog ? (
        <>
          {dialog.kind === 'reject' ? (
            <RejectDialog target={dialog.picked.card} onClose={() => setDialog(null)} onDone={done} />
          ) : null}
          {dialog.kind === 'score' ? (
            <ScoreDialog target={dialog.picked.card} onClose={() => setDialog(null)} onDone={done} />
          ) : null}
          {dialog.kind === 'slot' ? (
            <SlotDialog target={dialog.picked.card} onClose={() => setDialog(null)} onDone={done} />
          ) : null}
          {dialog.kind === 'note' ? (
            <NoteDialog target={dialog.picked.card} onClose={() => setDialog(null)} onDone={done} />
          ) : null}
          {dialog.kind === 'message' ? (
            <MessageDialog target={dialog.picked.card} onClose={() => setDialog(null)} onDone={done} />
          ) : null}
          {dialog.kind === 'reorder' ? (
            <ReorderDialog
              target={dialog.picked.card}
              total={dialog.picked.stage.counts.total}
              position={dialog.picked.card.position}
              onClose={() => setDialog(null)}
              onDone={done}
            />
          ) : null}
          {dialog.kind === 'move' ? (
            <MoveDialog
              target={dialog.picked.card}
              current_stage_id={dialog.picked.stage.id}
              current_category_id={dialog.picked.stage.category_id}
              onClose={() => setDialog(null)}
              onDone={done}
            />
          ) : null}
        </>
      ) : null}

      {detail_id !== null ? (
        <ApplicantDetailModal id={detail_id} onClose={() => setDetailId(null)} onChanged={refresh} />
      ) : null}

      {stage_form ? (
        <StageFormDialog
          category_id={category_id}
          stage={stage_form.stage}
          onClose={() => setStageForm(null)}
          onDone={done}
        />
      ) : null}

      {stage_delete ? (
        <ConfirmModal
          title={`Delete ${stage_delete.name}`}
          message="The Stage Is Unlinked From the Chain and Kept in History. It Must Be Empty First."
          confirm_label="Delete Stage"
          danger
          onConfirm={async () => {
            await admin_api.delete_stage(stage_delete.id);
            done('Stage Deleted');
          }}
          onClose={() => setStageDelete(null)}
        />
      ) : null}

      {bulk === 'reject' ? (
        <BulkRejectDialog
          ids={selected_ids}
          onClose={() => setBulk(null)}
          onDone={(m) => {
            setSelected(new Set());
            done(m);
          }}
        />
      ) : null}
      {bulk === 'move' ? (
        <BulkMoveDialog
          ids={selected_ids}
          stages={stages}
          onClose={() => setBulk(null)}
          onDone={(m) => {
            setSelected(new Set());
            done(m);
          }}
        />
      ) : null}
    </main>
  );
}
