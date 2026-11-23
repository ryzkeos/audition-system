import { admin_api } from '../../api/admin';
import { format_datetime } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { TableWrap } from '../../ui/Bits';
import { ErrorState, SkeletonBlock } from '../../ui/States';

export function LinkCheckPage() {
  const report = useAsync(() => admin_api.link_check(), []);
  const data = report.data;

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>link check</h1>
        <button type="button" className="btn" onClick={report.reload} disabled={report.loading}>
          {report.loading ? 'checking' : 'run check again'}
        </button>
      </div>
      <p className="muted">
        verify_links walks every stage chain and applicant chain and reports broken, duplicate, dangling or looping prev and next pointers.
      </p>

      {report.error && !data ? (
        <ErrorState message={report.error} onRetry={report.reload} />
      ) : !data ? (
        <SkeletonBlock rows={4} height="2.5rem" />
      ) : (
        <>
          <div className="state-box" role="status" style={{ marginBottom: 'var(--space-4)' }}>
            <strong className={data.ok ? 'ok-text' : 'bad-text'}>
              {data.ok ? 'all links are healthy' : `${data.issue_count} problem${data.issue_count === 1 ? '' : 's'} found`}
            </strong>
            <span className="muted">
              checked {format_datetime(data.checked_at)}, {data.lists.length} lists
            </span>
          </div>
          <TableWrap label="link check results">
            <table>
              <thead>
                <tr>
                  <th>list</th>
                  <th className="num">scope id</th>
                  <th className="num">nodes</th>
                  <th>result</th>
                  <th>issues</th>
                </tr>
              </thead>
              <tbody>
                {data.lists.map((l) => (
                  <tr key={`${l.kind}-${l.scope_id}`}>
                    <td>{l.kind === 'stage' ? 'stages in category' : 'applicants in stage'}</td>
                    <td className="num">{l.scope_id}</td>
                    <td className="num">{l.node_count}</td>
                    <td className={l.ok ? 'ok-text' : 'bad-text'}>{l.ok ? 'ok' : 'broken'}</td>
                    <td>
                      {l.issues.length === 0 ? (
                        <span className="muted">none</span>
                      ) : (
                        <ul className="menu-list">
                          {l.issues.map((issue, i) => (
                            <li key={i}>
                              <span className="code">{issue.code}</span> {issue.detail}
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </>
      )}
    </main>
  );
}
