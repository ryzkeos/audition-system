import { useState } from 'react';
import { admin_api } from '../../api/admin';
import type { UserRow } from '../../api/types';
import { format_datetime } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { TableWrap } from '../../ui/Bits';
import { ConfirmModal } from '../../ui/Modal';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';

export function UsersPage() {
  const toast = useToast();
  const users = useAsync(() => admin_api.users(), []);
  const [target, setTarget] = useState<UserRow | null>(null);

  return (
    <main className="page">
      <div className="page-head">
        <h1>users</h1>
      </div>
      {users.error && !users.data ? (
        <ErrorState message={users.error} onRetry={users.reload} />
      ) : !users.data ? (
        <SkeletonBlock rows={5} height="2.5rem" />
      ) : users.data.length === 0 ? (
        <EmptyState title="no users yet" />
      ) : (
        <TableWrap label="users">
          <table>
            <thead>
              <tr>
                <th>email</th>
                <th>role</th>
                <th>joined</th>
                <th>
                  <span className="sr-only">actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.email}</td>
                  <td>{u.role}</td>
                  <td>{format_datetime(u.created_at)}</td>
                  <td>
                    {u.role === 'user' ? (
                      <button type="button" className="btn btn-sm btn-quiet" onClick={() => setTarget(u)}>
                        make admin
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      {target ? (
        <ConfirmModal
          title={`make ${target.email} an admin`}
          message="admins can score, approve, reject and promote other users. this is checked on the server."
          confirm_label="make admin"
          onConfirm={async () => {
            await admin_api.promote(target.id);
            toast.push('success', `${target.email} is now an admin`);
            users.reload();
          }}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </main>
  );
}
