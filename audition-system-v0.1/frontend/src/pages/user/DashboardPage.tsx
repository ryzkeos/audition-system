import { Link } from 'react-router-dom';
import { user_api } from '../../api/user';
import type { OpenEvent } from '../../api/types';
import { useAuth } from '../../auth/AuthContext';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { UserNav } from './UserNav';

function window_label(event: OpenEvent): string {
  if (event.open_date && event.close_date) return `${format_date(event.open_date)} to ${format_date(event.close_date)}`;
  if (event.close_date) return `Open Until ${format_date(event.close_date)}`;
  if (event.open_date) return `Open Since ${format_date(event.open_date)}`;
  return 'Open Now';
}

export function DashboardPage() {
  const { user } = useAuth();
  const events = useAsync(() => user_api.open_events(), []);
  const is_applicant = user?.role === 'user';

  let body;
  if (events.error && !events.data) {
    body = <ErrorState message={events.error} onRetry={events.reload} />;
  } else if (!events.data) {
    body = <SkeletonBlock rows={3} height="9rem" />;
  } else if (events.data.events.length === 0) {
    body = <EmptyState title="No Audition Is Open" hint="New Auditions Will Show Up Here. Check Back Later." />;
  } else {
    body = (
      <ul className="event-list">
        {events.data.events.map((event) => (
          <li key={event.id} className="event-card">
            <div className="event-card-head">
              <h2>{event.name}</h2>
              <span className="muted">{window_label(event)}</span>
            </div>
            {event.categories.length > 0 ? (
              <ul className="event-cats" aria-label="Talent Categories">
                {event.categories.map((c) => (
                  <li key={c.id}>{c.name}</li>
                ))}
              </ul>
            ) : (
              <span className="muted">No Categories Yet</span>
            )}
            {user?.role === 'admin' ? null : (
              <Link className="btn" to={user ? '/apply' : '/login'}>
                {user ? 'Apply Now' : 'Log In to Apply'}
              </Link>
            )}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div>
      {is_applicant ? <UserNav /> : null}
      <main className="page">
        <h1>Audition Events</h1>
        <p className="muted">Browse Every Audition That Is Open for Applications</p>
        {body}
      </main>
    </div>
  );
}
