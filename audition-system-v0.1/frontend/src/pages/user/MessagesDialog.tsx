import { useState, type FormEvent } from 'react';
import type { UserApplication } from '../../api/types';
import { user_api } from '../../api/user';
import { format_datetime } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { TextAreaField } from '../../ui/Fields';
import { Modal } from '../../ui/Modal';
import { ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

export function MessagesDialog({ target, onClose }: { target: UserApplication; onClose: () => void }) {
  const toast = useToast();
  const thread = useAsync(() => user_api.messages(target.id), [target.id]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || text.trim() === '') return;
    setBusy(true);
    try {
      const result = await user_api.send_message(target.id, text.trim());
      thread.set_data({ messages: result.messages });
      setText('');
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Could Not Send, Please Try Again');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Messages for ${target.name}`} onClose={onClose}>
      {thread.error && !thread.data ? (
        <ErrorState message={thread.error} onRetry={thread.reload} />
      ) : !thread.data ? (
        <SkeletonBlock rows={3} height="3rem" />
      ) : (
        <>
          <div className="thread" aria-live="polite">
            {thread.data.messages.length === 0 ? (
              <p className="muted">No Messages Yet. Write to the Judges Below.</p>
            ) : (
              thread.data.messages.map((m) => (
                <div key={m.id} className="bubble" data-side={m.sender_role === 'admin' ? 'them' : 'mine'}>
                  <p>{m.body}</p>
                  <span className="muted">
                    {m.sender_role === 'admin' ? 'Judge' : 'You'}, {format_datetime(m.created_at)}
                  </span>
                </div>
              ))
            )}
          </div>
          <form className="form" onSubmit={submit} noValidate>
            <TextAreaField label="Your Message" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
            <button type="submit" className="btn" disabled={busy || text.trim() === ''}>
              {busy ? 'Sending' : 'Send Message'}
            </button>
          </form>
        </>
      )}
    </Modal>
  );
}
