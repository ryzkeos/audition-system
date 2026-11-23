import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../ui/States';

const LINKS = [
  { to: '/admin/board', label: 'stage board' },
  { to: '/admin/applicants', label: 'applicants' },
  { to: '/admin/overview', label: 'overview' },
  { to: '/admin/events', label: 'events' },
  { to: '/admin/audit', label: 'audit log' },
  { to: '/admin/link-check', label: 'link check' },
  { to: '/admin/users', label: 'users' },
];

export function AdminLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') {
    return (
      <main className="page">
        <EmptyState title="admins only" hint="your account does not have access to this area" />
      </main>
    );
  }
  return (
    <div>
      <nav className="admin-nav" aria-label="admin sections">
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
