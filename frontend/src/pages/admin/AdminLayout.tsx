import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../ui/States';

export function AdminLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') {
    return (
      <main className="page page-wide">
        <EmptyState title="Admins Only" hint="Your Account Does Not Have Access to This Area" />
      </main>
    );
  }
  return (
    <div>
      <Outlet />
    </div>
  );
}
