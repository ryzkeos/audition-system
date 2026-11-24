import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

const LINKS = [
  { to: '/applications', label: 'My Applications' },
  { to: '/apply', label: 'Apply' },
];

export function UserLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'admin') return <Navigate to="/admin/board" replace />;
  return (
    <div>
      <nav className="admin-nav" aria-label="Applicant Sections">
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
