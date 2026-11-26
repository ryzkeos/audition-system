import { useState } from 'react';
import { Link } from 'react-router-dom';
import { admin_api } from '../../api/admin';
import type { Category, EventItem } from '../../api/types';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { DateField } from '../../ui/DateField';
import { TextAreaField } from '../../ui/Fields';
import { FloatField } from '../../ui/FloatField';
import { FormDialog } from '../../ui/FormDialog';
import { Icon } from '../../ui/Icon';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

function EventDialog({ event, onClose, onDone }: { event?: EventItem; onClose: () => void; onDone: (m: string) => void }) {
  const [name, setName] = useState(event?.name ?? '');
  const [open_date, setOpen] = useState(event?.open_date ?? '');
  const [close_date, setClose] = useState(event?.close_date ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  return (
    <FormDialog
      title={event ? `Edit ${event.name}` : 'Create Audition Event'}
      submit_label={event ? 'Save Event' : 'Create Event'}
      onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === '') throw new Error('Event Name Is Required');
        if (open_date && close_date && close_date < open_date) throw new Error('Close Date Must Not Be Before Open Date');
        const body = {
          name: name.trim(),
          open_date: open_date || null,
          close_date: close_date || null,
          description: description.trim() === '' ? null : description.trim(),
        };
        if (event) await admin_api.update_event(event.id, body);
        else await admin_api.create_event(body);
        onDone(event ? 'Event Saved' : 'Event Created');
      }}
    >
      <FloatField label="Event Name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      <TextAreaField
        label="Description"
        rows={4}
        value={description}
        maxLength={600}
        onChange={(e) => setDescription(e.target.value)}
      />
      <div className="form-grid">
        <DateField label="Open Date" value={open_date} onChange={(e) => setOpen(e.target.value)} />
        <DateField label="Close Date" value={close_date} onChange={(e) => setClose(e.target.value)} />
      </div>
      <p className="muted">Applications Are Accepted Only While the Event Is Open and Today Is Inside This Window.</p>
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
      title={category ? `Rename ${category.name}` : 'Add Talent Category'}
      submit_label={category ? 'Rename' : 'Add Category'}
      onClose={onClose}
      onSubmit={async () => {
        if (name.trim() === '') throw new Error('Category Name Is Required');
        if (category) await admin_api.rename_category(category.id, name.trim());
        else await admin_api.create_category(event_id, name.trim());
        onDone(category ? 'Category Renamed' : 'Category Added');
      }}
    >
      <FloatField label="Category Name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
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
      done(event.is_active === 1 ? 'Event Closed' : 'Event Opened');
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    }
  }

  const error = events.error ?? categories.error;
  const loaded = events.data && categories.data;

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>Audition Events</h1>
        <button type="button" className="btn" onClick={() => setEventDialog({})}>
          <Icon name="plus" /> New Event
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
        <EmptyState title="No Events Yet" hint="Create an Event, Then Add Talent Categories to It" />
      ) : (
        <div className="panel-grid">
          {events.data?.map((event) => {
            const own = categories.data?.filter((c) => c.event_id === event.id) ?? [];
            return (
              <section key={event.id} className="panel" aria-label={event.name}>
                <div className="stage-title">
                  <h2>
                    <span className="ellipsis" title={event.name}>
                      {event.name}
                    </span>
                  </h2>
                  <span className="badge" data-status={event.is_active === 1 ? 'approved' : 'withdrawn'}>
                    {event.is_active === 1 ? 'Open' : 'Closed'}
                  </span>
                </div>
                <div className="split period">
                  <span className="muted">{format_date(event.open_date)}</span>
                  <span className="muted">{format_date(event.close_date)}</span>
                </div>
                <p className="event-desc" tabIndex={0}>
                  {event.description ?? 'No Description Yet'}
                </p>
                <div className="btn-row">
                  <button type="button" className="btn btn-sm" onClick={() => void toggle(event)}>
                    {event.is_active === 1 ? 'Close Event' : 'Open Event'}
                  </button>
                  <button type="button" className="btn btn-sm btn-quiet" onClick={() => setEventDialog({ event })}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-quiet"
                    onClick={() => setCategoryDialog({ event_id: event.id })}
                  >
                    Add Category
                  </button>
                </div>
                {own.length === 0 ? (
                  <p className="muted">No Categories Yet</p>
                ) : (
                  <ul className="row-list">
                    {own.map((category) => (
                      <li key={category.id} className="split">
                        <span className="ellipsis" title={category.name}>
                          {category.name}
                        </span>
                        <div className="stage-tools">
                          <button
                            type="button"
                            className="btn btn-sm btn-quiet"
                            onClick={() => setCategoryDialog({ event_id: event.id, category })}
                          >
                            Rename
                          </button>
                          <Link className="btn btn-sm btn-quiet" to={`/admin/board?event=${event.id}&category=${category.id}`}>
                            Open Board
                          </Link>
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
