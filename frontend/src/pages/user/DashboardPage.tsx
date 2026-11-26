import { Link } from 'react-router-dom';
import { user_api } from '../../api/user';
import type { EventStatus, OpenEvent } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';

const STATUS_LABEL: Record<EventStatus, string> = { open: 'Open', upcoming: 'Upcoming', ended: 'Ended' };
const STATUS_TONE: Record<EventStatus, string> = { open: 'approved', upcoming: 'pending', ended: 'withdrawn' };

function window_label(event: OpenEvent): string {
  if (event.open_date && event.close_date) return `${format_date(event.open_date)} to ${format_date(event.close_date)}`;
  if (event.close_date) return `Until ${format_date(event.close_date)}`;
  if (event.open_date) return `Since ${format_date(event.open_date)}`;
  return 'No Dates Set';
}

export function DashboardPage() {
  const { user } = useAuth();
  const events = useAsync(() => user_api.open_events(), []);

  let body;
  if (events.error && !events.data) {
    body = <ErrorState message={events.error} onRetry={events.reload} />;
  } else if (!events.data) {
    body = <SkeletonBlock rows={3} height="9rem" />;
  } else if (events.data.events.length === 0) {
    body = <EmptyState title="No Audition Events Yet" hint="New Auditions Will Show Up Here. Check Back Later." />;
  } else {
    body = (
      <ul className="event-list">
        {events.data.events.map((event) => (
          <li key={event.id} className="event-card">
            <div className="event-head">
              <div className="split">
                <h2 className="ellipsis" title={event.name}>
                  {event.name}
                </h2>
                <span className="badge" data-status={STATUS_TONE[event.status]}>
                  {STATUS_LABEL[event.status]}
                </span>
              </div>
              <span className="muted ellipsis period">{window_label(event)}</span>
            </div>
            <p className="event-desc" tabIndex={0}>
              {event.description ?? 'No Description Yet'}
            </p>
            {event.categories.length > 0 ? (
              <ul className="event-cats" aria-label="Talent Categories">
                {event.categories.map((c) => (
                  <li key={c.id}>{c.name}</li>
                ))}
              </ul>
            ) : (
              <span className="muted">No Categories Yet</span>
            )}
            {user?.role === 'admin' ? null : !user && event.status === 'open' ? (
              <Link className="btn" to="/login">
                Log In to Apply
              </Link>
            ) : (
              <Link
                className="btn"
                to={`/apply?event=${event.id}`}
                aria-disabled={event.status !== 'open'}
                tabIndex={event.status === 'open' ? undefined : -1}
                data-disabled={event.status !== 'open' ? 'true' : undefined}
              >
                {event.status === 'open' ? 'Apply Now' : event.status === 'upcoming' ? 'Not Open Yet' : 'Applications Closed'}
              </Link>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <main className="page page-wide">
      <h1>Audition Events</h1>
      <p className="muted">Browse Every Audition and Apply to the Ones That Are Open</p>
      {body}
    </main>
  );
}
