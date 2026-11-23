import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { ACCEPTED_TYPES, MAX_UPLOAD_MB, user_api } from '../../api/user';
import { format_date } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { FloatField } from '../../ui/FloatField';
import { SelectField } from '../../ui/Fields';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

interface FieldErrors {
  category?: string;
  name?: string;
  talent?: string;
  media?: string;
}

export function ApplyPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const events = useAsync(() => user_api.open_events(), []);
  const mine = useAsync(() => user_api.applications(), []);
  const [category_id, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [talent, setTalent] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [form_error, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement | null>(null);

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
          message={events.error ?? mine.error ?? 'something went wrong'}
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
  if (events.data.events.length === 0) {
    return (
      <main className="page">
        <h1>apply</h1>
        <EmptyState title="no event is open" hint="applications are only accepted while an event is open. check back later." />
      </main>
    );
  }

  const options = events.data.events.flatMap((event) =>
    event.categories.map((c) => ({
      value: c.id,
      label: `${event.name}: ${c.name}${active_categories.has(c.id) ? ' (already applied)' : ''}`,
    })),
  );

  function pick_file(next: File | null) {
    setErrors((e) => ({ ...e, media: undefined }));
    if (!next) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.includes(next.type)) {
      setErrors((e) => ({ ...e, media: 'use a jpeg, png, webp, mp4 or webm file' }));
      return;
    }
    if (next.size > MAX_UPLOAD_MB * 1024 * 1024) {
      setErrors((e) => ({ ...e, media: `file is too large, the limit is ${MAX_UPLOAD_MB} mb` }));
      return;
    }
    setFile(next);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const next: FieldErrors = {};
    if (category_id === '') next.category = 'choose a category';
    else if (active_categories.has(Number(category_id))) next.category = 'you already have an active application here';
    if (name.trim() === '') next.name = 'enter your name';
    if (talent.trim() === '') next.talent = 'describe your talent';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      const media_url = file ? await user_api.upload(file) : null;
      await user_api.apply({ category_id: Number(category_id), name: name.trim(), talent: talent.trim(), media_url });
      toast.push('success', 'application sent');
      navigate('/applications');
    } catch (err) {
      if (err instanceof ApiError && err.field === 'category_id') setErrors({ category: err.message });
      else if (err instanceof ApiError && err.field === 'name') setErrors({ name: err.message });
      else if (err instanceof ApiError && err.field === 'talent') setErrors({ talent: err.message });
      else setFormError(err instanceof Error ? err.message : 'something went wrong, please try again');
      setBusy(false);
    }
  }

  const windows = events.data.events.filter((e) => e.close_date);

  return (
    <main className="page">
      <h1>apply</h1>
      {windows.length > 0 ? (
        <p className="muted">{windows.map((e) => `${e.name} closes ${format_date(e.close_date)}`).join(', ')}</p>
      ) : null}
      <form className="card form" onSubmit={submit} noValidate>
        {form_error ? (
          <p className="form-error" role="alert">
            {form_error}
          </p>
        ) : null}
        <SelectField
          label="category"
          value={category_id}
          error={errors.category}
          onChange={(e) => setCategoryId(e.target.value)}
          options={[{ value: '', label: 'choose a category' }, ...options]}
        />
        <FloatField label="full name" value={name} maxLength={100} error={errors.name} onChange={(e) => setName(e.target.value)} />
        <FloatField label="talent" value={talent} maxLength={100} error={errors.talent} onChange={(e) => setTalent(e.target.value)} />
        <div className="upload-box">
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
          <button type="button" className="btn" onClick={() => picker.current?.click()}>
            {file ? 'change media' : 'add photo or video'}
          </button>
          <span className="muted">optional, jpeg png webp mp4 webm, up to {MAX_UPLOAD_MB} mb</span>
          {errors.media ? (
            <p className="field-error" role="alert">
              {errors.media}
            </p>
          ) : null}
          {file && preview ? (
            <div className="upload-preview">
              {file.type.startsWith('video/') ? (
                <video src={preview} controls preload="metadata" />
              ) : (
                <img src={preview} alt="selected upload preview" />
              )}
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => setFile(null)}>
                remove
              </button>
            </div>
          ) : null}
        </div>
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'sending' : 'send application'}
        </button>
      </form>
    </main>
  );
}
