import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { FloatField } from '../ui/FloatField';
import { useToast } from '../ui/ToastProvider';

interface AuthFormProps {
  mode: 'login' | 'signup';
  password_reset_enabled: boolean;
}

export function AuthForm({ mode, password_reset_enabled }: AuthFormProps) {
  const { user, login, signup } = useAuth();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  if (user) return <Navigate to="/" replace />;

  const is_login = mode === 'login';

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setErrors({});
    try {
      if (is_login) await login(email, password);
      else await signup(email, password);
    } catch (err) {
      if (err instanceof ApiError && (err.field === 'email' || err.field === 'password')) {
        setErrors({ [err.field]: err.message });
      } else if (err instanceof ApiError && err.status === 0) {
        toast.push('error', err.message);
      } else {
        setErrors({ form: err instanceof ApiError ? err.message : 'Something Went Wrong' });
      }
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <form className="card form" onSubmit={submit} noValidate>
        <h1>{is_login ? 'Log In' : 'Create Account'}</h1>
        {errors.form ? (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        ) : null}
        <FloatField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          error={errors.email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <FloatField
          label="Password"
          type="password"
          autoComplete={is_login ? 'current-password' : 'new-password'}
          value={password}
          error={errors.password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Please Wait' : is_login ? 'Log In' : 'Sign Up'}
        </button>
        <p className="muted">
          {is_login ? (
            <>
              No Account? <Link to="/signup">Sign Up</Link>
            </>
          ) : (
            <>
              Have an Account? <Link to="/login">Log In</Link>
            </>
          )}
        </p>
        {is_login && password_reset_enabled ? (
          <p className="muted">
            <Link to="/forgot-password">Forgot Password (Insecure Draft)</Link>
          </p>
        ) : null}
      </form>
    </main>
  );
}
