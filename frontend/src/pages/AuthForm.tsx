import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { age_from, GENDER_OPTIONS } from '../lib/age';
import { DateField } from '../ui/DateField';
import { FloatField } from '../ui/FloatField';
import { SelectField } from '../ui/Fields';
import { Logo } from '../ui/Logo';
import { PasswordField } from '../ui/PasswordField';
import { useToast } from '../ui/ToastProvider';

interface AuthFormProps {
  mode: 'login' | 'signup';
  password_reset_enabled: boolean;
}

type Errors = Record<string, string | undefined>;

const EMPTY = {
  full_name: '',
  email: '',
  phone: '',
  birthdate: '',
  gender: '',
  password: '',
  confirm_password: '',
};

export function AuthForm({ mode, password_reset_enabled }: AuthFormProps) {
  const { user, login, signup } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  if (user) return <Navigate to="/" replace />;

  const is_login = mode === 'login';
  const age = age_from(values.birthdate);

  function set(key: keyof typeof EMPTY) {
    return (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  }

  function check(): Errors {
    const found: Errors = {};
    if (values.email.trim() === '') found.email = 'Enter Your Email';
    if (values.password === '') found.password = 'Enter Your Password';
    if (is_login) return found;
    if (values.full_name.trim() === '') found.full_name = 'Enter Your Full Name';
    if (values.birthdate === '') found.birthdate = 'Enter Your Birthdate';
    else if (age === null) found.birthdate = 'Enter a Valid Birthdate';
    if (values.gender === '') found.gender = 'Choose a Gender';
    if (values.password !== '' && values.password.length < 8) found.password = 'Use at Least 8 Characters';
    if (values.confirm_password === '') found.confirm_password = 'Re-Enter Your Password';
    else if (values.confirm_password !== values.password) found.confirm_password = 'Passwords Do Not Match';
    return found;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found = check();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      if (is_login) await login(values.email.trim(), values.password);
      else await signup({ ...values, email: values.email.trim(), full_name: values.full_name.trim() });
    } catch (err) {
      if (err instanceof ApiError && err.field) {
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
    <main className="page auth-page">
      <form className={`card form auth-card${is_login ? '' : ' auth-card-wide'}`} onSubmit={submit} noValidate>
        <div className="auth-head">
          <Logo size={44} />
          <h1>Audisys Talent</h1>
          <p>{is_login ? 'Login To Your Account' : 'Create Your Account'}</p>
        </div>
        {errors.form ? (
          <p className="form-error" role="alert">
            {errors.form}
          </p>
        ) : null}
        <div className="form-grid">
          {is_login ? null : (
            <div className="span-2">
              <FloatField
                label="Full Name"
                autoComplete="name"
                maxLength={100}
                value={values.full_name}
                error={errors.full_name}
                onChange={set('full_name')}
              />
            </div>
          )}
          <div className="span-2">
            <FloatField
              label="Email"
              type="email"
              autoComplete="email"
              value={values.email}
              error={errors.email}
              onChange={set('email')}
            />
          </div>
          {is_login ? null : (
            <>
              <DateField label="Birthdate" value={values.birthdate} error={errors.birthdate} onChange={set('birthdate')} />
              <FloatField
                label="Age"
                floated
                readOnly
                tabIndex={-1}
                value={age === null ? '' : String(age)}
                onChange={() => undefined}
              />
              <SelectField label="Gender" value={values.gender} error={errors.gender} options={GENDER_OPTIONS} onChange={set('gender')} />
              <FloatField
                label="Phone (Optional)"
                type="tel"
                autoComplete="tel"
                maxLength={30}
                value={values.phone}
                error={errors.phone}
                onChange={set('phone')}
              />
            </>
          )}
          <div className={is_login ? 'span-2' : undefined}>
            <PasswordField
              label="Password"
              help={!is_login}
              autoComplete={is_login ? 'current-password' : 'new-password'}
              value={values.password}
              error={errors.password}
              onChange={set('password')}
            />
          </div>
          {is_login ? null : (
            <PasswordField
              label="Re-Enter Password"
              help
              autoComplete="new-password"
              value={values.confirm_password}
              error={errors.confirm_password}
              onChange={set('confirm_password')}
            />
          )}
        </div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Please Wait' : is_login ? 'Log In' : 'Sign Up'}
        </button>
        <div className="auth-foot">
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
        </div>
      </form>
    </main>
  );
}
