import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { UserNav } from './UserNav';

export function UserLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin/board" replace />;
  return (
    <div>
      <UserNav />
      <Outlet />
    </div>
  );
}
