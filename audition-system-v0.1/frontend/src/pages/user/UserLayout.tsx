import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

const LINKS = [
  { to: '/applications', label: 'my applications' },
  { to: '/apply', label: 'apply' },
];

export function UserLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin/board" replace />;
  return (
    <div>
      <nav className="admin-nav" aria-label="applicant sections">
        {LINKS.map((link) => (
          <NavLink key={link.to} to={link.to}>
            {link.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
