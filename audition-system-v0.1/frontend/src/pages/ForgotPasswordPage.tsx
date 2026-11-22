import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { FloatField } from '../ui/FloatField';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function request(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ token: string | null }>('/auth/password-reset/request', {
        method: 'POST',
        body: { email },
      });
      if (data.token) setToken(data.token);
      setMessage('token created. this draft shows it here because email is not set up');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'something went wrong');
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api<{ ok: boolean }>('/auth/password-reset/confirm', {
        method: 'POST',
        body: { token, password },
      });
      setMessage('password changed. you can log in now');
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="card form">
        <h1>reset password</h1>
        <p className="form-error" role="note">
          not secure. this is a draft stub and must not be used for real accounts.
        </p>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p role="status">{message}</p> : null}
        <form className="form" onSubmit={request} noValidate>
          <FloatField label="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className="btn" disabled={busy}>
            get reset token
          </button>
        </form>
        <form className="form" onSubmit={confirm} noValidate>
          <FloatField label="token" value={token} onChange={(e) => setToken(e.target.value)} />
          <FloatField
            label="new password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" className="btn" disabled={busy}>
            set new password
          </button>
        </form>
        <p className="muted">
          <Link to="/login">back to log in</Link>
        </p>
      </div>
    </main>
  );
}
