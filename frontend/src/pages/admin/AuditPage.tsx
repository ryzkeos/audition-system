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
        <h1>audit log</h1>
      </div>
      <div className="toolbar">
        <FloatField label="action starts with (e.g. applicant.approve)" value={action_input} onChange={(e) => setActionInput(e.target.value)} />
        <FloatField label="applicant id" inputMode="numeric" value={applicant} onChange={(e) => setApplicant(e.target.value)} />
      </div>

      {log.error && !log.data ? (
        <ErrorState message={log.error} onRetry={log.reload} />
      ) : !log.data ? (
        <SkeletonBlock rows={8} height="2.25rem" />
      ) : log.data.items.length === 0 ? (
        <EmptyState title="no log entries match" />
      ) : (
        <>
          <TableWrap label="audit log">
            <table aria-busy={log.loading ? 'true' : undefined}>
              <thead>
                <tr>
                  <th>when</th>
                  <th>actor</th>
                  <th>action</th>
                  <th className="num">applicant</th>
                  <th className="num">from stage</th>
                  <th className="num">to stage</th>
                </tr>
              </thead>
              <tbody>
                {log.data.items.map((row) => (
                  <tr key={row.id}>
                    <td>{format_datetime(row.created_at)}</td>
                    <td>{row.actor_email ?? 'system'}</td>
                    <td>
                      {action_label(row.action)}
                      {row.action.endsWith('.auto') ? <strong> (auto)</strong> : null}
                    </td>
                    <td className="num">{row.applicant_id ?? 'none'}</td>
                    <td className="num">{row.from_stage_id ?? 'none'}</td>
                    <td className="num">{row.to_stage_id ?? 'none'}</td>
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
