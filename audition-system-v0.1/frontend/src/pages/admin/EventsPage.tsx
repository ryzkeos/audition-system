import { useState } from 'react';
import { Link } from 'react-router-dom';
import { admin_api } from '../../api/admin';
import type { Category, EventItem } from '../../api/types';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { FloatField } from '../../ui/FloatField';
import { FormDialog } from '../../ui/FormDialog';
import { Icon } from '../../ui/Icon';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

function EventDialog({ event, onClose, onDone }: { event?: EventItem; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState(event?.name ?? '');
  const [open_date, setOpen] = useState(event?.open_date ?? '');
  const [close_date, setClose] = useState(event?.close_date ?? '');
  return (
    <FormDialog
      title={event ? `edit ${event.name}` : 'create audition event'}
      submit_label={event ? 'save event' : 'create event'}
      onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === '') throw new Error('event name is required');
        if (open_date && close_date && close_date < open_date) throw new Error('close date must not be before open date');
        const body = { name: name.trim(), open_date: open_date || null, close_date: close_date || null };
        if (event) await admin_api.update_event(event.id, body);
        else await admin_api.create_event(body);
        onDone(event ? 'event saved' : 'event created');
      }}
    >
      <FloatField label="event name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <FloatField label="open date" type="date" value={open_date} onChange={(e) => setOpen(e.target.value)} />
      <FloatField label="close date" type="date" value={close_date} onChange={(e) => setClose(e.target.value)} />
      <p className="muted">applications are accepted only while the event is open and today is inside this window.</p>
    </FormDialog>
  );
}

function CategoryDialog({
  event_id,
  category,
  onClose,
  onDone,
}: {
  event_id: number;
  category?: Category;
  onClose: () => void;
  onDone: (m: string) => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  return (
    <FormDialog
      title={category ? `rename ${category.name}` : 'add talent category'}
      submit_label={category ? 'rename' : 'add category'}
      onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === '') throw new Error('category name is required');
        if (category) await admin_api.rename_category(category.id, name.trim());
        else await admin_api.create_category(event_id, name.trim());
        onDone(category ? 'category renamed' : 'category added');
      }}
    >
      <FloatField label="category name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
    </FormDialog>
  );
}

export function EventsPage() {
  const toast = useToast();
  const events = useAsync(() => admin_api.events(), []);
  const categories = useAsync(() => admin_api.categories(), []);
  const [event_dialog, setEventDialog] = useState<{ event?: EventItem } | null>(null);
  const [category_dialog, setCategoryDialog] = useState<{ event_id: number; category?: Category } | null>(null);

  function done(message: string) {
    toast.push('success', message);
    events.reload();
    categories.reload();
  }

  async function toggle(event: EventItem) {
    try {
      await admin_api.set_event_open(event.id, event.is_active !== 1);
      done(event.is_active === 1 ? 'event closed' : 'event opened');
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'something went wrong');
    }
  }

  const error = events.error ?? categories.error;
  const loaded = events.data && categories.data;

  return (
    <main className="page">
      <div className="page-head">
        <h1>audition events</h1>
        <button type="button" className="btn" onClick={() => setEventDialog({})}>
          <Icon name="plus" /> new event
        </button>
      </div>

      {error && !loaded ? (
        <ErrorState
          message={error}
          onRetry={() => {
            events.reload();
            categories.reload();
          }}
        />
      ) : !loaded ? (
        <SkeletonBlock rows={3} height="7rem" />
      ) : events.data?.length === 0 ? (
        <EmptyState title="no events yet" hint="create an event, then add talent categories to it" />
      ) : (
        <div className="section" style={{ display: 'grid', gap: 'var(--space-4)' }}>
          {events.data?.map((event) => {
            const own = categories.data?.filter((c) => c.event_id === event.id) ?? [];
            return (
              <section key={event.id} className="stage-col" aria-label={event.name}>
                <div className="stage-title">
                  <h2 style={{ margin: 0 }}>{event.name}</h2>
                  <span className="badge" data-status={event.is_active === 1 ? 'approved' : 'withdrawn'}>
                    {event.is_active === 1 ? 'open' : 'closed'}
                  </span>
                </div>
                <p className="muted" style={{ margin: 0 }}>
                  {format_date(event.open_date)} to {format_date(event.close_date)}
                </p>
                <div className="stage-tools">
                  <button type="button" className="btn btn-sm" onClick={() => void toggle(event)}>
                    {event.is_active === 1 ? 'close event' : 'open event'}
                  </button>
                  <button type="button" className="btn btn-sm btn-quiet" onClick={() => setEventDialog({ event })}>
                    edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-quiet"
                    onClick={() => setCategoryDialog({ event_id: event.id })}
                  >
                    add category
                  </button>
                </div>
                {own.length === 0 ? (
                  <p className="muted">no categories yet.</p>
                ) : (
                  <ul className="notice-list">
                    {own.map((category) => (
                      <li key={category.id} className="notice-item">
                        <div className="stage-title">
                          <strong>{category.name}</strong>
                          <div className="stage-tools">
                            <Link className="btn btn-sm btn-quiet" to={`/admin/board?category=${category.id}`}>
                              open board
                            </Link>
                            <button
                              type="button"
                              className="btn btn-sm btn-quiet"
                              onClick={() => setCategoryDialog({ event_id: event.id, category })}
                            >
                              rename
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {event_dialog ? (
        <EventDialog event={event_dialog.event} onClose={() => setEventDialog(null)} onDone={done} />
      ) : null}
      {category_dialog ? (
        <CategoryDialog
          event_id={category_dialog.event_id}
          category={category_dialog.category}
          onClose={() => setCategoryDialog(null)}
          onDone={done}
        />
      ) : null}
    </main>
  );
}
