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
      setMessage('Token Created. This Draft Shows It Here Because Email Is Not Set Up');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something Went Wrong');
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
      setMessage('Password Changed. You Can Log In Now');
      setPassword('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something Went Wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="page">
      <div className="card form">
        <h1>Reset Password</h1>
        <p className="form-error" role="note">
          Not Secure. This Is a Draft Stub and Must Not Be Used for Real Accounts.
        </p>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p role="status">{message}</p> : null}
        <form className="form" onSubmit={request} noValidate>
          <FloatField label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" className="btn" disabled={busy}>
            Get Reset Token
          </button>
        </form>
        <form className="form" onSubmit={confirm} noValidate>
          <FloatField label="Token" value={token} onChange={(e) => setToken(e.target.value)} />
          <FloatField
            label="New Password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <button type="submit" className="btn" disabled={busy}>
            Set New Password
          </button>
        </form>
        <p className="muted">
          <Link to="/login">Back to Log In</Link>
        </p>
      </div>
    </main>
  );
}
