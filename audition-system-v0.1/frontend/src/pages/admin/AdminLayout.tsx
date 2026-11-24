import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { EmptyState } from '../../ui/States';

const LINKS = [
  { to: '/admin/board', label: 'Stage Board' },
  { to: '/admin/applicants', label: 'Applicants' },
  { to: '/admin/overview', label: 'Overview' },
  { to: '/admin/events', label: 'Events' },
  { to: '/admin/audit', label: 'Audit Log' },
  { to: '/admin/link-check', label: 'Link Check' },
  { to: '/admin/users', label: 'Users' },
];

export function AdminLayout() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') {
    return (
      <main className="page">
        <EmptyState title="Admins Only" hint="Your Account Does Not Have Access to This Area" />
      </main>
    );
  }
  return (
    <div>
      <nav className="admin-nav" aria-label="Admin Sections">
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
