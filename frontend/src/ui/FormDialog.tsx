import { useState, type FormEvent, type ReactNode } from 'react';
import { Modal } from './Modal';

interface FormDialogProps {
  title: string;
  submit_label: string;
  danger?: boolean;
  onSubmit: () => Promise<void>;
  onClose: () => void;
  children: ReactNode;
}

export function FormDialog({ title, submit_label, danger, onSubmit, onClose, children }: FormDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'something went wrong, please try again');
      setBusy(false);
    }
  }

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet" onClick={onClose} disabled={busy}>
            cancel
          </button>
          <button type="submit" form="form-dialog" className={`btn${danger ? ' btn-danger' : ''}`} disabled={busy}>
            {busy ? 'please wait' : submit_label}
          </button>
        </>
      }
    >
      <form id="form-dialog" className="form" onSubmit={submit} noValidate>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
        {children}
      </form>
    </Modal>
  );
}
