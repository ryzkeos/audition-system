import { useAuth } from '../auth/AuthContext';

export function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <main className="page">
      <h1>welcome</h1>
      <p className="muted">
        signed in as {user.email} ({user.role})
      </p>
      <div className="state-box">
        <strong>{user.role === 'admin' ? 'admin tools are coming in phase 2' : 'applications are coming in phase 2'}</strong>
        <span className="muted">phase 1 covers setup, the data model, the linked list module and auth.</span>
      </div>
    </main>
  );
}
