import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { Icon } from './Icon';
import { useToast } from './ToastProvider';

export function ProfileMenu() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    function on_pointer(event: PointerEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    function on_key(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', on_pointer);
    document.addEventListener('keydown', on_key);
    return () => {
      document.removeEventListener('pointerdown', on_pointer);
      document.removeEventListener('keydown', on_key);
    };
  }, [open]);

  if (!user) return null;
  const name = user.full_name?.trim() || user.email.split('@')[0] || user.email;
  const initial = name.charAt(0).toUpperCase();

  async function sign_out() {
    setOpen(false);
    try {
      await logout();
    } catch {
      toast.push('error', 'Could Not Log Out, Please Try Again');
    }
  }

  return (
    <div className="profile-menu" ref={root}>
      <button
        type="button"
        className="profile-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {user.avatar_url ? (
          <img className="user-avatar" src={user.avatar_url} alt="" />
        ) : (
          <span className="user-avatar" aria-hidden="true">
            {initial}
          </span>
        )}
        <span className="profile-name ellipsis">{name}</span>
        <span className="profile-chevron" data-open={open}>
          <Icon name="chevron-down" size={16} />
        </span>
      </button>
      {open ? (
        <div className="profile-pop" role="menu" aria-label="Account">
          <div className="profile-pop-head">
            <strong className="ellipsis">{name}</strong>
            <span className="muted ellipsis">{user.email}</span>
          </div>
          <Link role="menuitem" to="/" onClick={() => setOpen(false)}>
            <Icon name="home" /> Home
          </Link>
          <Link role="menuitem" to="/profile" onClick={() => setOpen(false)}>
            <Icon name="user" /> Profile
          </Link>
          <button type="button" role="menuitem" onClick={() => void sign_out()}>
            <Icon name="logout" /> Log Out
          </button>
        </div>
      ) : null}
    </div>
  );
}
