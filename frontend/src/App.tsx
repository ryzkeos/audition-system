import { useEffect, useState, type ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { api } from './api/client';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AuthForm } from './pages/AuthForm';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { LandingPage } from './pages/LandingPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { ApplicantsPage } from './pages/admin/ApplicantsPage';
import { AuditPage } from './pages/admin/AuditPage';
import { BoardPage } from './pages/admin/BoardPage';
import { EventsPage } from './pages/admin/EventsPage';
import { LinkCheckPage } from './pages/admin/LinkCheckPage';
import { OverviewPage } from './pages/admin/OverviewPage';
import { UsersPage } from './pages/admin/UsersPage';
import { ApplyPage } from './pages/user/ApplyPage';
import { DashboardPage } from './pages/user/DashboardPage';
import { MyApplicationsPage } from './pages/user/MyApplicationsPage';
import { ProfilePage } from './pages/user/ProfilePage';
import { UserLayout } from './pages/user/UserLayout';
import { MainNav } from './ui/MainNav';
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
      toast.push('error', 'Could Not Log Out, Please Try Again');
    }
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <Link to="/" className="app-brand">
          Audisys Talent
        </Link>
        <MainNav />
        <div className="app-actions">
          {user ? <NotificationsBell /> : null}
          <ThemeToggle />
          {user ? (
            <button type="button" className="btn btn-quiet" onClick={sign_out}>
              Log Out
            </button>
          ) : (
            <>
              <Link to="/login" className="btn btn-quiet">
                Log In
              </Link>
              <Link to="/signup" className="btn">
                Sign Up
              </Link>
            </>
          )}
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
      <main className="page" aria-busy="true" aria-label="Loading">
        <span className="skeleton" style={{ height: '2rem', width: '40%' }} />
        <span className="skeleton" style={{ height: '8rem', marginTop: '1rem' }} />
      </main>
    );
  }
  if (status === 'error') {
    return (
      <main className="page">
        <div className="state-box" role="alert">
          <strong>Could Not Load Your Session</strong>
          <span className="muted">{error}</span>
          <button type="button" className="btn" onClick={retry}>
            Retry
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
        <strong>Page Not Found</strong>
        <Link to="/">Go Home</Link>
      </div>
    </main>
  );
}

function Routed() {
  const { status, user } = useAuth();
  const location = useLocation();
  const [reset_enabled, set_reset_enabled] = useState(false);

  useEffect(() => {
    api<{ password_reset_enabled: boolean }>('/config')
      .then((data) => set_reset_enabled(data.password_reset_enabled))
      .catch(() => set_reset_enabled(false));
  }, []);

  if (location.pathname === '/' && !user) {
    return status === 'loading' ? <main className="landing" aria-busy="true" /> : <LandingPage />;
  }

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
        <Route path="/dashboard" element={<DashboardPage />} />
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
          <Route path="/profile" element={<ProfilePage />} />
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
