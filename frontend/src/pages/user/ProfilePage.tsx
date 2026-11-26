import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { user_api } from '../../api/user';
import { useAuth } from '../../auth/AuthContext';
import { useAsync } from '../../lib/useAsync';
import { FloatField } from '../../ui/FloatField';
import { ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

type Errors = Record<string, string | undefined>;

function field_errors(err: unknown, fallback: Errors = {}): Errors {
  if (err instanceof ApiError && err.field) return { [err.field]: err.message };
  return { ...fallback, form: err instanceof Error ? err.message : 'Something Went Wrong, Please Try Again' };
}

export function ProfilePage() {
  const toast = useToast();
  const { user, update_user } = useAuth();
  const profile = useAsync(() => user_api.profile(), []);
  const [email, setEmail] = useState('');
  const [full_name, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pw_errors, setPwErrors] = useState<Errors>({});
  const [pw_busy, setPwBusy] = useState(false);

  useEffect(() => {
    if (!profile.data) return;
    setEmail(profile.data.email);
    setFullName(profile.data.full_name ?? '');
    setPhone(profile.data.phone ?? '');
  }, [profile.data]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found: Errors = {};
    if (email.trim() === '') found.email = 'Enter Your Email';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const saved = await user_api.save_profile({
        email: email.trim(),
        full_name: full_name.trim() === '' ? null : full_name.trim(),
        phone: phone.trim() === '' ? null : phone.trim(),
      });
      if (user) update_user({ ...user, email: saved.email });
      profile.set_data(saved);
      toast.push('success', 'Profile Saved');
    } catch (err) {
      setErrors(field_errors(err));
    } finally {
      setBusy(false);
    }
  }

  async function change_password(event: FormEvent) {
    event.preventDefault();
    if (pw_busy) return;
    const found: Errors = {};
    if (current === '') found.current_password = 'Enter Your Current Password';
    if (next === '') found.new_password = 'Enter a New Password';
    else if (next !== confirm) found.confirm = 'Passwords Do Not Match';
    setPwErrors(found);
    if (Object.keys(found).length > 0) return;
    setPwBusy(true);
    try {
      await user_api.change_password(current, next);
      setCurrent('');
      setNext('');
      setConfirm('');
      toast.push('success', 'Password Changed');
    } catch (err) {
      setPwErrors(field_errors(err));
    } finally {
      setPwBusy(false);
    }
  }

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>Profile</h1>
      </div>
      {profile.error && !profile.data ? (
        <ErrorState message={profile.error} onRetry={profile.reload} />
      ) : !profile.data ? (
        <SkeletonBlock rows={4} height="3.25rem" />
      ) : (
        <div className="profile-grid">
          <form className="card form" onSubmit={save} noValidate aria-label="Your Details">
            <h2 className="ellipsis">Your Details</h2>
            {errors.form ? (
              <p className="form-error" role="alert">
                {errors.form}
              </p>
            ) : null}
            <FloatField label="Email" type="email" value={email} maxLength={254} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
            <FloatField label="Full Name" value={full_name} maxLength={100} error={errors.full_name} onChange={(e) => setFullName(e.target.value)} />
            <FloatField label="Phone" type="tel" value={phone} maxLength={30} error={errors.phone} onChange={(e) => setPhone(e.target.value)} />
            <button type="submit" className="btn" disabled={busy}>
              {busy ? 'Saving' : 'Save Profile'}
            </button>
          </form>
          <form className="card form" onSubmit={change_password} noValidate aria-label="Change Password">
            <h2 className="ellipsis">Change Password</h2>
            {pw_errors.form ? (
              <p className="form-error" role="alert">
                {pw_errors.form}
              </p>
            ) : null}
            <FloatField
              label="Current Password"
              type="password"
              value={current}
              error={pw_errors.current_password}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <FloatField
              label="New Password"
              type="password"
              value={next}
              error={pw_errors.new_password}
              onChange={(e) => setNext(e.target.value)}
            />
            <FloatField
              label="Confirm New Password"
              type="password"
              value={confirm}
              error={pw_errors.confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <button type="submit" className="btn" disabled={pw_busy}>
              {pw_busy ? 'Saving' : 'Change Password'}
            </button>
          </form>
        </div>
      )}
    </main>
  );
}
