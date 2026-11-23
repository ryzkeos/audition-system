import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api/client';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthForm } from './pages/AuthForm';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { ApplicantsPage } from './pages/admin/ApplicantsPage';
import { AuditPage } from './pages/admin/AuditPage';
import { BoardPage } from './pages/admin/BoardPage';
import { EventsPage } from './pages/admin/EventsPage';
import { LinkCheckPage } from './pages/admin/LinkCheckPage';
import { OverviewPage } from './pages/admin/OverviewPage';
import { UsersPage } from './pages/admin/UsersPage';
import { ApplyPage } from './pages/user/ApplyPage';
import { MyApplicationsPage } from './pages/user/MyApplicationsPage';
import { UserLayout } from './pages/user/UserLayout';
import { NotificationsBell } from './ui/NotificationsBell';
import { ThemeProvider, ThemeToggle } from './ui/ThemeProvider';
import { ToastProvider, useToast } from './ui/ToastProvider';

function Shell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const toast = useToast();

  async function sign_out() {
    try {
      await logout();
    } catch {
      toast.push('error', 'could not log out, please try again');
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="app-brand">
          audition-system
        </Link>
        <div className="app-actions">
          {user ? <NotificationsBell /> : null}
          <ThemeToggle />
          {user ? (
            <button type="button" className="btn btn-quiet" onClick={sign_out}>
              log out
            </button>
          ) : null}
        </div>
      </header>
      {children}
    </div>
  );
}

function Gate({ children }: { children: ReactNode }) {
  const { user, status, error, retry } = useAuth();

  if (status === 'loading') {
    return (
      <main className="page" aria-busy="true" aria-label="loading">
        <span className="skeleton" style={{ height: '2rem', width: '40%' }} />
        <span className="skeleton" style={{ height: '8rem', marginTop: '1rem' }} />
      </main>
    );
  }
  if (status === 'error') {
    return (
      <main className="page">
        <div className="state-box" role="alert">
          <strong>could not load your session</strong>
          <span className="muted">{error}</span>
          <button type="button" className="btn" onClick={retry}>
            retry
          </button>
        </div>
      </main>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <main className="page">
      <div className="state-box">
        <strong>page not found</strong>
        <Link to="/">go home</Link>
      </div>
    </main>
  );
}

function Routed() {
  const { status } = useAuth();
  const [reset_enabled, set_reset_enabled] = useState(false);

  useEffect(() => {
    api<{ password_reset_enabled: boolean }>('/config')
      .then((data) => set_reset_enabled(data.password_reset_enabled))
      .catch(() => set_reset_enabled(false));
  }, []);

  return (
    <Shell>
      <Routes>
        <Route
          path="/"
          element={
            <Gate>
              <HomePage />
            </Gate>
          }
        />
        <Route
          path="/login"
          element={status === 'loading' ? <Gate>{null}</Gate> : <AuthForm mode="login" password_reset_enabled={reset_enabled} />}
        />
        <Route
          path="/signup"
          element={status === 'loading' ? <Gate>{null}</Gate> : <AuthForm mode="signup" password_reset_enabled={reset_enabled} />}
        />
        <Route
          path="/admin"
          element={
            <Gate>
              <AdminLayout />
            </Gate>
          }
        >
          <Route index element={<Navigate to="board" replace />} />
          <Route path="board" element={<BoardPage />} />
          <Route path="applicants" element={<ApplicantsPage />} />
          <Route path="overview" element={<OverviewPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="link-check" element={<LinkCheckPage />} />
          <Route path="users" element={<UsersPage />} />
        </Route>
        <Route
          element={
            <Gate>
              <UserLayout />
            </Gate>
          }
        >
          <Route path="/applications" element={<MyApplicationsPage />} />
          <Route path="/apply" element={<ApplyPage />} />
        </Route>
        <Route path="/forgot-password" element={reset_enabled ? <ForgotPasswordPage /> : <NotFound />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Shell>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routed />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
