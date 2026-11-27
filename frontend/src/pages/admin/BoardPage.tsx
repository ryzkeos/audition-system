import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { admin_api } from '../../api/admin';
import type { Card, Stage, Status } from '../../api/types';
import { useAsync } from '../../lib/useAsync';
import { useCatalog } from '../../lib/useCatalog';
import { EventCategoryFilter } from '../../ui/EventCategoryFilter';
import { SearchBar } from '../../ui/SearchBar';
import { SelectField } from '../../ui/Fields';
import { Icon } from '../../ui/Icon';
import { ConfirmModal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { ActionMenu, type MenuAction } from './ActionMenu';
import { ApplicantDetailModal } from './ApplicantDetailModal';
import { QueueView } from './QueueView';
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

export function BoardPage() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const catalog = useCatalog();
  const [filters_open, setFiltersOpen] = useState(false);

  const requested_category = Number(params.get('category')) || 0;
  const requested_event = Number(params.get('event')) || 0;
  const linked = catalog.categories.find((c) => c.id === requested_category);
  const event_id = linked?.event_id ?? requested_event ?? 0;
  const event_ids = new Set(catalog.categories.map((c) => c.event_id));
  const active_event =
    catalog.events.find((e) => e.id === event_id)?.id ?? catalog.events.find((e) => event_ids.has(e.id))?.id ?? catalog.events[0]?.id ?? 0;
  const event_categories = catalog.categories.filter((c) => c.event_id === active_event);
  const category_id = event_categories.find((c) => c.id === requested_category)?.id ?? event_categories[0]?.id ?? 0;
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
  const [queue_stage, setQueueStage] = useState<Stage | null>(null);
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

      {catalog.error && catalog.loading ? (
        <ErrorState message={catalog.error} onRetry={catalog.reload} />
      ) : catalog.loading ? (
        <SkeletonBlock rows={2} />
      ) : catalog.events.length === 0 ? (
        <EmptyState title="No Audition Events Yet" hint="Create an Event on the Events Page First" />
      ) : (
        <>
          <div className="scope-row">
            <EventCategoryFilter
              events={catalog.events}
              categories={catalog.categories}
              event_id={String(active_event)}
              category_id={category_id ? String(category_id) : ''}
              onEvent={(value) => {
                const first = catalog.categories.find((c) => String(c.event_id) === value);
                setParams(first ? { event: value, category: String(first.id) } : { event: value });
                setSelected(new Set());
              }}
              onCategory={(value) => {
                setParams({ event: String(active_event), category: value });
                setSelected(new Set());
              }}
            />
          </div>
          <SearchBar
            label="Search Name or Talent"
            value={q_input}
            onChange={setQInput}
            filter_count={status ? 1 : 0}
            filters_open={filters_open}
            onToggleFilters={() => setFiltersOpen((v) => !v)}
            filters={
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
            }
          />

          {board.error && !board.data ? (
            <ErrorState message={board.error} onRetry={board.reload} />
          ) : !board.data ? (
            <SkeletonBlock rows={3} height="6rem" />
          ) : !category_id ? (
            <EmptyState title="No Talent Categories in This Event" hint="Add a Category to This Event on the Events Page" />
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
                    onQueue={setQueueStage}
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
              <div className="btn-row">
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

      {queue_stage ? (
        <QueueView
          stage={queue_stage}
          next_stage={stages.find((s) => s.id === queue_stage.next_id) ?? null}
          onClose={() => setQueueStage(null)}
          onChanged={refresh}
        />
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
