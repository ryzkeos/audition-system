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
        <h1>Link Check</h1>
        <button type="button" className="btn" onClick={report.reload} disabled={report.loading}>
          {report.loading ? 'Checking' : 'Run Check Again'}
        </button>
      </div>
      <p className="muted">
        Checks Every Stage Chain and Applicant Chain for Broken, Duplicate, Dangling or Looping Prev and Next Pointers.
      </p>

      {report.error && !data ? (
        <ErrorState message={report.error} onRetry={report.reload} />
      ) : !data ? (
        <SkeletonBlock rows={4} height="2.5rem" />
      ) : (
        <>
          <div className="state-box" role="status" style={{ marginBottom: 'var(--space-4)' }}>
            <strong className={data.ok ? 'ok-text' : 'bad-text'}>
              {data.ok ? 'All Links Are Healthy' : `${data.issue_count} Problem${data.issue_count === 1 ? '' : 's'} Found`}
            </strong>
            <span className="muted">
              Checked {format_datetime(data.checked_at)}, {data.lists.length} Lists
            </span>
          </div>
          <TableWrap label="Link Check Results">
            <table>
              <thead>
                <tr>
                  <th className="c">List</th>
                  <th className="c">Scope ID</th>
                  <th className="c">Nodes</th>
                  <th className="c">Result</th>
                  <th>Issues</th>
                </tr>
              </thead>
              <tbody>
                {data.lists.map((l) => (
                  <tr key={`${l.kind}-${l.scope_id}`}>
                    <td className="c">{l.kind === 'stage' ? 'Stages in Category' : 'Applicants in Stage'}</td>
                    <td className="c">{l.scope_id}</td>
                    <td className="c">{l.node_count}</td>
                    <td className={`c ${l.ok ? 'ok-text' : 'bad-text'}`}>{l.ok ? 'OK' : 'Broken'}</td>
                    <td>
                      {l.issues.length === 0 ? (
                        <span className="muted">None</span>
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
