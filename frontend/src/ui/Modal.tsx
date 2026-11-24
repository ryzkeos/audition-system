import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const open_modals: object[] = [];

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: 'dialog' | 'sheet';
  wide?: boolean;
}

export function Modal({ title, onClose, children, footer, variant = 'dialog', wide = false }: ModalProps) {
  const title_id = useId();
  const panel = useRef<HTMLDivElement | null>(null);
  const close_ref = useRef(onClose);
  close_ref.current = onClose;

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const original_overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const root = panel.current;
    if (root) {
      const preferred = root.querySelector<HTMLElement>('[data-autofocus]');
      const first = preferred ?? root.querySelector<HTMLElement>('.modal-body input, .modal-body textarea, .modal-body select, .modal-body button');
      (first ?? root).focus();
    }
    const token = {};
    open_modals.push(token);

    function on_keydown(event: KeyboardEvent) {
      if (open_modals[open_modals.length - 1] !== token) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        close_ref.current();
        return;
      }
      const el = panel.current;
      if (event.key !== 'Tab' || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0] as HTMLElement;
      const last = items[items.length - 1] as HTMLElement;
      const active = document.activeElement;
      if (!el.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', on_keydown);
    return () => {
      document.removeEventListener('keydown', on_keydown);
      const index = open_modals.indexOf(token);
      if (index >= 0) open_modals.splice(index, 1);
      document.body.style.overflow = original_overflow;
      previous?.focus();
    };
  }, []);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={panel}
        className={`modal modal-${variant}${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title_id}
        tabIndex={-1}
      >
        <header className="modal-header">
          <h2 id={title_id}>{title}</h2>
          <button type="button" className="btn btn-quiet btn-icon" aria-label="Close Dialog" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-footer">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

interface ConfirmProps {
  title: string;
  message: string;
  confirm_label: string;
  danger?: boolean;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function ConfirmModal({ title, message, confirm_label, danger, onConfirm, onClose }: ConfirmProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something Went Wrong, Please Try Again');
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
            Cancel
          </button>
          <button type="button" className={`btn${danger ? ' btn-danger' : ''}`} onClick={confirm} disabled={busy} data-autofocus>
            {busy ? 'Please Wait' : confirm_label}
          </button>
        </>
      }
    >
      <p>{message}</p>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
