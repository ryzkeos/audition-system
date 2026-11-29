import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { MAX_UPLOAD_MB, user_api } from '../../api/user';
import { useAuth } from '../../auth/AuthContext';
import { useAsync } from '../../lib/useAsync';
import { age_from, GENDER_OPTIONS } from '../../lib/age';
import { Avatar } from '../../ui/Bits';
import { DateField } from '../../ui/DateField';
import { SelectField } from '../../ui/Fields';
import { FloatField } from '../../ui/FloatField';
import { Icon } from '../../ui/Icon';
import { PasswordField } from '../../ui/PasswordField';
import { ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

type Errors = Record<string, string | undefined>;

function field_errors(err: unknown, fallback: Errors = {}): Errors {
  if (err instanceof ApiError && err.field) return { [err.field]: err.message };
  return { ...fallback, form: err instanceof Error ? err.message : 'Something Went Wrong, Please Try Again' };
}

const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function ProfilePage() {
  const toast = useToast();
  const { user, update_user } = useAuth();
  const profile = useAsync(() => user_api.profile(), []);
  const [email, setEmail] = useState('');
  const [full_name, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthdate, setBirthdate] = useState('');
  const [gender, setGender] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [photo_busy, setPhotoBusy] = useState(false);
  const [photo_error, setPhotoError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement | null>(null);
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
    setBirthdate(profile.data.birthdate ?? '');
    setGender(profile.data.gender ?? '');
  }, [profile.data]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const found: Errors = {};
    if (email.trim() === '') found.email = 'Enter Your Email';
    if (birthdate !== '' && age_from(birthdate) === null) found.birthdate = 'Enter a Valid Birthdate';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const saved = await user_api.save_profile({
        email: email.trim(),
        full_name: full_name.trim() === '' ? null : full_name.trim(),
        phone: phone.trim() === '' ? null : phone.trim(),
        birthdate: birthdate === '' ? null : birthdate,
        gender: gender === '' ? null : gender,
      });
      if (user) update_user({ ...user, email: saved.email, full_name: saved.full_name });
      profile.set_data(saved);
      toast.push('success', 'Profile Saved');
    } catch (err) {
      setErrors(field_errors(err));
    } finally {
      setBusy(false);
    }
  }

  async function save_photo(file: File | null) {
    if (photo_busy) return;
    setPhotoError(null);
    if (file) {
      if (!AVATAR_TYPES.includes(file.type)) {
        setPhotoError('Choose a JPEG, PNG or WebP Image');
        return;
      }
      if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        setPhotoError(`File Is Too Large, the Limit Is ${MAX_UPLOAD_MB} MB`);
        return;
      }
    }
    setPhotoBusy(true);
    try {
      const url = file ? await user_api.upload(file) : null;
      const saved = await user_api.set_avatar(url);
      if (user) update_user({ ...user, avatar_url: saved.avatar_url });
      profile.set_data(saved);
      toast.push('success', file ? 'Profile Picture Updated' : 'Profile Picture Removed');
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Something Went Wrong, Please Try Again');
    } finally {
      setPhotoBusy(false);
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
        <div className="profile-page">
          <section className="card profile-hero" aria-label="Profile Picture">
            <div className="profile-photo">
              <Avatar name={profile.data.full_name ?? profile.data.email} url={profile.data.avatar_url} size="xl" />
            </div>
            <div className="profile-hero-text">
              <h2 className="ellipsis" title={profile.data.full_name ?? profile.data.email}>
                {profile.data.full_name ?? 'Your Name'}
              </h2>
              <span className="muted ellipsis" title={profile.data.email}>
                {profile.data.email}
              </span>
              <span className="muted profile-hint">
                JPEG, PNG or WebP up to {MAX_UPLOAD_MB} MB. Shows Beside Your Name Across the Site. Your Talent Entry Is Uploaded Separately When You Apply.
              </span>
              {photo_error ? (
                <p className="field-error" role="alert">
                  {photo_error}
                </p>
              ) : null}
            </div>
            <input
              ref={picker}
              type="file"
              hidden
              accept={AVATAR_TYPES.join(',')}
              onChange={(e) => {
                void save_photo(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <div className="btn-row profile-hero-actions">
              <button type="button" className="btn" disabled={photo_busy} onClick={() => picker.current?.click()}>
                <Icon name="camera" size={16} /> {photo_busy ? 'Uploading' : profile.data.avatar_url ? 'Change Picture' : 'Upload Picture'}
              </button>
              {profile.data.avatar_url ? (
                <button type="button" className="btn btn-quiet" disabled={photo_busy} onClick={() => void save_photo(null)}>
                  Remove
                </button>
              ) : null}
            </div>
          </section>
          <div className="profile-grid">
          <form className="card form" onSubmit={save} noValidate aria-label="Your Details">
            <h2 className="ellipsis">Your Details</h2>
            {errors.form ? (
              <p className="form-error" role="alert">
                {errors.form}
              </p>
            ) : null}
            <div className="form-grid">
              <div className="span-2">
                <FloatField label="Full Name" value={full_name} maxLength={100} error={errors.full_name} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="span-2">
                <FloatField label="Email" type="email" value={email} maxLength={254} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <DateField label="Birthdate" value={birthdate} error={errors.birthdate} onChange={(e) => setBirthdate(e.target.value)} />
              <FloatField label="Age" floated readOnly tabIndex={-1} value={age_from(birthdate)?.toString() ?? ''} onChange={() => undefined} />
              <SelectField label="Gender" value={gender} options={GENDER_OPTIONS} onChange={(e) => setGender(e.target.value)} />
              <FloatField label="Phone" type="tel" value={phone} maxLength={30} error={errors.phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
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
            <PasswordField
              label="Current Password"
              value={current}
              error={pw_errors.current_password}
              onChange={(e) => setCurrent(e.target.value)}
            />
            <PasswordField
              label="New Password"
              help
              value={next}
              error={pw_errors.new_password}
              onChange={(e) => setNext(e.target.value)}
            />
            <PasswordField
              label="Confirm New Password"
              value={confirm}
              error={pw_errors.confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
            <button type="submit" className="btn" disabled={pw_busy}>
              {pw_busy ? 'Saving' : 'Change Password'}
            </button>
          </form>
          </div>
        </div>
      )}
    </main>
  );
}
