import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Icon, type IconName } from './Icon';

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
}

const GUEST: NavItem[] = [{ to: '/dashboard', label: 'Dashboard', icon: 'home' }];

const APPLICANT: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'home' },
  { to: '/applications', label: 'My Applications', icon: 'file' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

const ADMIN: NavItem[] = [
  { to: '/admin/board', label: 'Stage Board', icon: 'board' },
  { to: '/admin/applicants', label: 'Applicants', icon: 'users' },
  { to: '/admin/overview', label: 'Overview', icon: 'chart' },
  { to: '/admin/events', label: 'Events', icon: 'calendar' },
  { to: '/admin/audit', label: 'Audit Log', icon: 'list' },
  { to: '/admin/link-check', label: 'Link Check', icon: 'link' },
  { to: '/admin/users', label: 'Users', icon: 'user' },
];

export function MainNav() {
  const { user } = useAuth();
  const items = !user ? GUEST : user.role === 'admin' ? ADMIN : APPLICANT;
  return (
    <nav className="main-nav" aria-label="Main">
      {items.map((item) => (
        <NavLink key={item.to} to={item.to}>
          <Icon name={item.icon} size={16} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
