import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function HomePage() {
  const { user } = useAuth();
  if (!user) return null;
  return <Navigate to={user.role === 'admin' ? '/admin/board' : '/applications'} replace />;
}
