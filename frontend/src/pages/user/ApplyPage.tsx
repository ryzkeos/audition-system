import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { ACCEPTED_TYPES, MAX_UPLOAD_MB, user_api } from '../../api/user';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { FloatField } from '../../ui/FloatField';
import { SelectField, TextAreaField } from '../../ui/Fields';
import { Icon } from '../../ui/Icon';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

interface FieldErrors {
  category?: string;
  name?: string;
  talent?: string;
  reason?: string;
  media?: string;
}

export function ApplyPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [params] = useSearchParams();
  const event_id = Number(params.get('event')) || 0;
  const events = useAsync(() => user_api.open_events(), []);
  const mine = useAsync(() => user_api.applications(), []);
  const [category_id, setCategoryId] = useState('');
  const profile = useAsync(() => user_api.profile(), []);
  const [name, setName] = useState('');
  const [reason, setReason] = useState('');
  const [talent, setTalent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [form_error, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const full_name = profile.data?.full_name;
    if (full_name) setName((current) => current || full_name);
  }, [profile.data]);

  const active_categories = useMemo(() => {
    const ids = new Set<number>();
    for (const a of mine.data?.applications ?? []) {
      if (a.status === 'pending' || a.status === 'approved') ids.add(a.category_id);
    }
    return ids;
  }, [mine.data]);

  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  if ((events.error && !events.data) || (mine.error && !mine.data)) {
    return (
      <main className="page">
        <ErrorState
          message={events.error ?? mine.error ?? 'Something Went Wrong'}
          onRetry={() => {
            events.reload();
            mine.reload();
          }}
        />
      </main>
    );
  }
  if (!events.data || !mine.data) {
    return (
      <main className="page" aria-busy="true">
        <SkeletonBlock rows={4} height="3.25rem" />
      </main>
    );
  }
  if (event_id === 0) return <Navigate to="/dashboard" replace />;
  const event = events.data.events.find((e) => e.id === event_id);
  if (!event) {
    return (
      <main className="page">
        <h1>Apply</h1>
        <EmptyState
          title="Event Not Found"
          hint="This Audition Event Does Not Exist or Is Not Listed Anymore"
          action={
            <Link to="/dashboard" className="btn">
              Back to Events
            </Link>
          }
        />
      </main>
    );
  }
  if (event.status !== 'open') {
    return (
      <main className="page">
        <h1>{event.name}</h1>
        <EmptyState
          title={event.status === 'upcoming' ? 'This Event Is Not Open Yet' : 'Applications Are Closed'}
          hint="Applications Are Only Accepted While the Event Is Open"
          action={
            <Link to="/dashboard" className="btn">
              Back to Events
            </Link>
          }
        />
      </main>
    );
  }

  const options = event.categories.map((c) => ({
    value: c.id,
    label: `${c.name}${active_categories.has(c.id) ? ' (Already Applied)' : ''}`,
  }));

  function pick_file(next: File | null) {
    setErrors((e) => ({ ...e, media: undefined }));
    if (!next) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(next.type)) {
      setErrors((e) => ({ ...e, media: 'Use a JPEG, PNG, WebP, MP4 or WebM File' }));
      return;
    }
    if (next.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setErrors((e) => ({ ...e, media: `File Is Too Large, the Limit Is ${MAX_UPLOAD_MB} MB` }));
      return;
    }
    setFile(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const next: FieldErrors = {};
    if (category_id === '') next.category = 'Choose a Category';
    else if (active_categories.has(Number(category_id))) next.category = 'You Already Have an Active Application Here';
    if (name.trim() === '') next.name = 'Enter Your Name';
    if (talent.trim() === '') next.talent = 'Describe Your Talent';
    if (reason.trim() === '') next.reason = 'Tell Us Why You Would Like to Join';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      const media_url = file ? await user_api.upload(file) : null;
      await user_api.apply({
        category_id: Number(category_id),
        name: name.trim(),
        talent: talent.trim(),
        reason: reason.trim(),
        media_url,
      });
      toast.push('success', 'Application Sent');
      navigate('/applications');
    } catch (err) {
      if (err instanceof ApiError && err.field === 'category_id') setErrors({ category: err.message });
      else if (err instanceof ApiError && err.field === 'name') setErrors({ name: err.message });
      else if (err instanceof ApiError && err.field === 'talent') setErrors({ talent: err.message });
      else if (err instanceof ApiError && err.field === 'reason') setErrors({ reason: err.message });
      else setFormError(err instanceof Error ? err.message : 'Something Went Wrong, Please Try Again');
      setBusy(false);
    }
  }

  return (
    <main className="page page-narrow">
      <div className="page-head">
        <h1 className="ellipsis" title={event.name}>
          {event.name}
        </h1>
        <Link to="/dashboard" className="btn btn-quiet btn-sm">
          Back to Events
        </Link>
      </div>
      {event.close_date ? <p className="muted">Closes {format_date(event.close_date)}</p> : null}
      <form className="card form apply-card" onSubmit={submit} noValidate>
        {form_error ? (
          <p className="form-error" role="alert">
            {form_error}
          </p>
        ) : null}
        <SelectField
          label="Category"
          value={category_id}
          error={errors.category}
          onChange={(e) => setCategoryId(e.target.value)}
          options={[{ value: '', label: 'Choose a Category' }, ...options]}
        />
        <FloatField label="Full Name" value={name} maxLength={100} error={errors.name} onChange={(e) => setName(e.target.value)} />
        <FloatField label="Talent" value={talent} maxLength={100} error={errors.talent} onChange={(e) => setTalent(e.target.value)} />
        <TextAreaField
          label="Why Would You Like to Join?"
          rows={4}
          maxLength={500}
          value={reason}
          error={errors.reason}
          onChange={(e) => setReason(e.target.value)}
        />
        <span className="muted counter">{reason.length} / 500</span>
        <div className="media-field">
          <input
            ref={picker}
            type="file"
            hidden
            accept={ACCEPTED_TYPES.join(',')}
            onChange={(e) => {
              pick_file(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
          {file && preview ? (
            <div className="media-preview">
              {file.type.startsWith('video/') ? (
                <video src={preview} controls preload="metadata" />
              ) : (
                <img src={preview} alt="Selected Upload Preview" />
              )}
              <div className="btn-row">
                <button type="button" className="btn btn-quiet" onClick={() => picker.current?.click()}>
                  Change Media
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setFile(null)}>
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="dropzone"
              onClick={() => picker.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                pick_file(e.dataTransfer.files[0] ?? null);
              }}
            >
              <span className="dropzone-icon">
                <Icon name="upload" size={26} />
              </span>
              <strong>Add Your Talent Entry</strong>
              <span className="muted">Show the Judges Your Talent. Click or Drop a File, Optional, Up to {MAX_UPLOAD_MB} MB</span>
              <span className="muted">JPEG, PNG, WebP, MP4 or WebM</span>
            </button>
          )}
          {errors.media ? (
            <p className="field-error" role="alert">
              {errors.media}
            </p>
          ) : null}
        </div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Sending' : 'Send Application'}
        </button>
      </form>
    </main>
  );
}
