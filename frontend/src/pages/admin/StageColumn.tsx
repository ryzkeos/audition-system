import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { admin_api } from '../../api/admin';
import type { Card, Stage, Status } from '../../api/types';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { Avatar, FlagMark, QuotaBar, StatusBadge } from '../../ui/Bits';
import { Icon } from '../../ui/Icon';
import { Pagination } from '../../ui/Pagination';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';

interface StageColumnProps {
  stage: Stage;
  is_first: boolean;
  is_last: boolean;
  version: number;
  status: Status | '';
  q: string;
  onOpen: (card: Card) => void;
  onApprove: (card: Card) => void;
  onReorder: (card_id: number, position: number) => void;
  onEdit: (stage: Stage) => void;
  onDelete: (stage: Stage) => void;
  onShift: (stage: Stage, direction: -1 | 1) => void;
  onQueue: (stage: Stage) => void;
}

const PAGE_SIZE = 8;

export function StageColumn(props: StageColumnProps) {
  const { stage, status, q, version } = props;
  const [page, setPage] = useState(1);
  const [drag_id, setDragId] = useState<number | null>(null);
  const [over_id, setOverId] = useState<number | null>(null);
  const refocus = useRef<number | null>(null);
  const list = useRef<HTMLUListElement | null>(null);

  useEffect(() => setPage(1), [status, q, stage.id]);

  const cards = useAsync(
    () => admin_api.stage_cards(stage.id, { status, q, page, page_size: PAGE_SIZE }),
    [stage.id, status, q, page, version],
  );

  useEffect(() => {
    if (refocus.current === null || cards.loading) return;
    const node = list.current?.querySelector<HTMLElement>(`[data-card-main="${refocus.current}"]`);
    node?.focus();
    refocus.current = null;
  }, [cards.data, cards.loading]);

  function on_keydown(event: KeyboardEvent<HTMLElement>, card: Card) {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const target = event.key === 'ArrowUp' ? card.position - 1 : card.position + 1;
    if (target < 1 || target > stage.counts.total) return;
    refocus.current = card.id;
    props.onReorder(card.id, target);
  }

  function on_drag_over(event: DragEvent<HTMLElement>, card: Card) {
    if (drag_id === null || drag_id === card.id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setOverId(card.id);
  }

  function on_drop(event: DragEvent<HTMLElement>, card: Card) {
    event.preventDefault();
    if (drag_id !== null && drag_id !== card.id) {
      refocus.current = drag_id;
      props.onReorder(drag_id, card.position);
    }
    setDragId(null);
    setOverId(null);
  }

  const data = cards.data;

  return (
    <section className="stage-col" data-full={stage.full ? 'true' : undefined} aria-label={`Stage ${stage.position}: ${stage.name}`}>
      <div className="stage-head">
        <div className="stage-title">
          <h3>
            <span className="chain-pos">{stage.position}</span>
            <span className="ellipsis" title={stage.name}>
              {stage.name}
            </span>
          </h3>
          <div className="stage-tools">
            <button
              type="button"
              className="btn btn-icon btn-sm"
              aria-label={`Start Queue for ${stage.name}`}
              title="Start Queue"
              onClick={() => props.onQueue(stage)}
            >
              <Icon name="play" />
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-icon btn-sm"
              aria-label={`Move ${stage.name} Earlier`}
              disabled={props.is_first}
              onClick={() => props.onShift(stage, -1)}
            >
              <Icon name="chevron-left" />
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-icon btn-sm"
              aria-label={`Move ${stage.name} Later`}
              disabled={props.is_last}
              onClick={() => props.onShift(stage, 1)}
            >
              <Icon name="chevron-right" />
            </button>
            <button type="button" className="btn btn-quiet btn-icon btn-sm" aria-label={`Edit ${stage.name}`} onClick={() => props.onEdit(stage)}>
              <Icon name="edit" />
            </button>
            <button type="button" className="btn btn-quiet btn-icon btn-sm" aria-label={`Delete ${stage.name}`} onClick={() => props.onDelete(stage)}>
              <Icon name="trash" />
            </button>
          </div>
        </div>
        <QuotaBar approved={stage.approved} quota={stage.quota} />
        <div className="stage-meta">
          <span>Pass Score {stage.pass_score}</span>
          <span>{stage.counts.total} in Chain</span>
          <span>{stage.counts.pending} Pending</span>
          <span>{stage.counts.rejected} Rejected</span>
          <span>{stage.approved} Approved</span>
          {stage.full ? (
            <strong className="ok-text">Stage Full</strong>
          ) : (
            <span>{Math.max(0, stage.quota - stage.approved)} Open Slots</span>
          )}
        </div>
      </div>

      <div className="stage-body">
        {cards.error && !data ? (
          <ErrorState message={cards.error} onRetry={cards.reload} />
        ) : !data ? (
          <SkeletonBlock rows={3} height="4.5rem" />
        ) : data.items.length === 0 ? (
          <EmptyState title="No Applicants" hint={status || q ? 'Nothing Matches the Filters' : 'This Stage Is Empty'} />
        ) : (
          <>
            <div className="stage-scroll">
              <ul className="card-list" ref={list} aria-busy={cards.loading ? 'true' : undefined}>
                {data.items.map((card, index) => (
                  <li key={card.id}>
                    {index > 0 || card.position > 1 ? (
                      <span className="card-link" aria-hidden="true">
                        <Icon name="arrow-down" size={14} />
                      </span>
                    ) : null}
                    <div
                      className="app-card"
                      data-dragging={drag_id === card.id ? 'true' : undefined}
                      data-over={over_id === card.id ? 'true' : undefined}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', String(card.id));
                        e.dataTransfer.effectAllowed = 'move';
                        setDragId(card.id);
                      }}
                      onDragOver={(e) => on_drag_over(e, card)}
                      onDragLeave={() => setOverId(null)}
                      onDrop={(e) => on_drop(e, card)}
                      onDragEnd={() => {
                        setDragId(null);
                        setOverId(null);
                      }}
                    >
                      <div className="card-row">
                        <Avatar name={card.name} url={card.avatar_url} />
                        <button
                          type="button"
                          className="card-main"
                          data-card-main={card.id}
                          aria-haspopup="dialog"
                          aria-label={`${card.name}, Position ${card.position}, Open Actions. Alt Plus Arrow Keys Reorder`}
                          onClick={() => props.onOpen(card)}
                          onKeyDown={(e) => on_keydown(e, card)}
                        >
                          <strong>{card.name}</strong>
                          <span className="muted">{card.talent}</span>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm card-approve"
                          aria-label={`Approve ${card.name}`}
                          title="Approve"
                          disabled={card.status === 'approved' || card.status === 'withdrawn'}
                          onClick={() => props.onApprove(card)}
                        >
                          <Icon name="check" size={16} />
                          <span className="card-approve-text">Approve</span>
                        </button>
                        <span className="chain-pos grip" title="Drag to Reorder" aria-hidden="true">
                          {card.position}
                        </span>
                      </div>
                      <div className="card-sub">
                        <span className="card-state">
                          <StatusBadge status={card.status} />
                          <FlagMark flagged={card.is_flagged} />
                        </span>
                        <span className="card-meta">
                          <span>Score {format_score(card.score)}</span>
                          {card.audition_slot ? <span>{format_datetime(card.audition_slot)}</span> : null}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <Pagination page={data.page} page_size={data.page_size} total={data.total} onPage={setPage} />
          </>
        )}
      </div>
    </section>
  );
}
