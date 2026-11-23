import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  if (user.role === 'admin') return <Navigate to="/admin/board" replace />;
  return (
    <main className="page">
      <h1>welcome</h1>
      <p className="muted">
        signed in as {user.email} ({user.role})
      </p>
      <div className="state-box">
        <strong>applications are coming in phase 4</strong>
        <span className="muted">the admin area is ready. the applicant screens come next.</span>
      </div>
    </main>
  );
}
