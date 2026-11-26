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
    <main className="page page-wide">
      <div className="page-head">
        <h1>Users</h1>
      </div>
      {users.error && !users.data ? (
        <ErrorState message={users.error} onRetry={users.reload} />
      ) : !users.data ? (
        <SkeletonBlock rows={5} height="2.5rem" />
      ) : users.data.length === 0 ? (
        <EmptyState title="No Users Yet" />
      ) : (
        <TableWrap label="Users">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th className="c">Role</th>
                <th className="c">Joined</th>
                <th className="act">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name ?? 'Not Set'}</td>
                  <td>{u.email}</td>
                  <td className="c">{u.role === 'admin' ? 'Admin' : 'User'}</td>
                  <td className="c">{format_datetime(u.created_at)}</td>
                  <td className="act">
                    {u.role === 'user' ? (
                      <button type="button" className="btn btn-sm btn-quiet" onClick={() => setTarget(u)}>
                        Make Admin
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
          title={`Make ${target.email} an Admin`}
          message="Admins Can Score, Approve, Reject and Promote Other Users. This Is Checked on the Server."
          confirm_label="Make Admin"
          onConfirm={async () => {
            await admin_api.promote(target.id);
            toast.push('success', `${target.email} Is Now an Admin`);
            users.reload();
          }}
          onClose={() => setTarget(null)}
        />
      ) : null}
    </main>
  );
}
