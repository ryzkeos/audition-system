import { useEffect, useState } from 'react';
import { admin_api } from '../../api/admin';
import { action_label, format_datetime } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { TableWrap } from '../../ui/Bits';
import { FloatField } from '../../ui/FloatField';
import { Pagination } from '../../ui/Pagination';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';

export function AuditPage() {
  const [action_input, setActionInput] = useState('');
  const [action, setAction] = useState('');
  const [applicant, setApplicant] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => setAction(action_input.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [action_input]);
  useEffect(() => setPage(1), [action, applicant]);

  const applicant_id = /^\d+$/.test(applicant) ? Number(applicant) : undefined;
  const log = useAsync(
    () => admin_api.audit({ action, applicant_id, page, page_size: 20 }),
    [action, applicant_id, page],
  );

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>Audit Log</h1>
      </div>
      <div className="toolbar">
        <FloatField label="Action Starts With (e.g. applicant.approve)" value={action_input} onChange={(e) => setActionInput(e.target.value)} />
        <FloatField label="Applicant ID" inputMode="numeric" value={applicant} onChange={(e) => setApplicant(e.target.value)} />
      </div>

      {log.error && !log.data ? (
        <ErrorState message={log.error} onRetry={log.reload} />
      ) : !log.data ? (
        <SkeletonBlock rows={8} height="2.25rem" />
      ) : log.data.items.length === 0 ? (
        <EmptyState title="No Log Entries Match" />
      ) : (
        <>
          <TableWrap label="Audit Log">
            <table aria-busy={log.loading ? 'true' : undefined}>
              <thead>
                <tr>
                  <th className="c">When</th>
                  <th>Actor</th>
                  <th className="c">Action</th>
                  <th className="c">Applicant</th>
                  <th className="c">From Stage</th>
                  <th className="c">To Stage</th>
                </tr>
              </thead>
              <tbody>
                {log.data.items.map((row) => (
                  <tr key={row.id}>
                    <td className="c">{format_datetime(row.created_at)}</td>
                    <td>{row.actor_email ?? 'System'}</td>
                    <td className="c">
                      {action_label(row.action)}
                      {row.action.endsWith('.auto') ? <strong> (Auto)</strong> : null}
                    </td>
                    <td className="c">{row.applicant_id ?? 'None'}</td>
                    <td className="c">{row.from_stage_id ?? 'None'}</td>
                    <td className="c">{row.to_stage_id ?? 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={log.data.page} page_size={log.data.page_size} total={log.data.total} onPage={setPage} />
        </>
      )}
    </main>
  );
}
