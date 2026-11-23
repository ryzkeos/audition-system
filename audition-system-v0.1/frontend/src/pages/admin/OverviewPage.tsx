import { useState } from 'react';
import { admin_api } from '../../api/admin';
import type { StageCounts } from '../../api/types';
import { useAsync } from '../../lib/useAsync';
import { StatusBadge, TableWrap, QuotaBar } from '../../ui/Bits';
import { Icon } from '../../ui/Icon';
import { Pagination } from '../../ui/Pagination';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { STATUS_LABEL, format_datetime } from '../../lib/format';

type ListStatus = 'pending' | 'approved' | 'rejected';

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat">
      <span className="muted">{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function CountCells({ counts }: { counts: StageCounts }) {
  return (
    <>
      <td className="num">{counts.total}</td>
      <td className="num">{counts.pending}</td>
      <td className="num">{counts.approved}</td>
      <td className="num">{counts.rejected}</td>
      <td className="num">{counts.withdrawn}</td>
    </>
  );
}

const COUNT_HEADS = ['total', 'pending', 'approved', 'rejected', 'withdrawn'] as const;
const COUNT_LABEL: Record<(typeof COUNT_HEADS)[number], string> = {
  total: 'Total',
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function OverviewPage() {
  const toast = useToast();
  const overview = useAsync(() => admin_api.overview(), []);
  const [tab, setTab] = useState<ListStatus>('rejected');
  const [page, setPage] = useState(1);
  const list = useAsync(
    () => admin_api.applicants({ status: tab, sort: 'created_at', dir: 'desc', page, page_size: 10 }),
    [tab, page],
  );

  async function call_back(id: number, name: string) {
    try {
      await admin_api.call_back(id);
      toast.push('success', `${name} Called Back to the Tail of Their Stage`);
      list.reload();
      overview.reload();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    }
  }

  const data = overview.data;

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>System Overview</h1>
        <a className="btn btn-quiet" href={admin_api.overview_csv_url()} download="overview.csv">
          <Icon name="download" /> Export CSV
        </a>
      </div>

      {overview.error && !data ? (
        <ErrorState message={overview.error} onRetry={overview.reload} />
      ) : !data ? (
        <SkeletonBlock rows={4} height="4rem" />
      ) : (
        <>
          <div className="stats-grid">
            <Stat label="Total Applications" value={data.totals.total} />
            <Stat label="Pending" value={data.totals.pending} />
            <Stat label="Approved" value={data.totals.approved} />
            <Stat label="Rejected" value={data.totals.rejected} />
            <Stat label="Withdrawn" value={data.totals.withdrawn} />
          </div>

          <section className="section">
            <h2>By Category</h2>
            <TableWrap label="Applications by Category">
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    {COUNT_HEADS.map((h) => (
                      <th key={h} className="num">
                        {COUNT_LABEL[h]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.by_category.map((c) => (
                    <tr key={c.category_id}>
                      <td>{c.category_name}</td>
                      <CountCells counts={c.counts} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </section>

          <section className="section">
            <h2>By Stage and Quota Progress</h2>
            <TableWrap label="Applications by Stage">
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Stage</th>
                    <th>Quota Progress</th>
                    {COUNT_HEADS.map((h) => (
                      <th key={h} className="num">
                        {COUNT_LABEL[h]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.by_stage.map((s) => (
                    <tr key={s.stage_id}>
                      <td>{s.category_name}</td>
                      <td>
                        {s.position}. {s.stage_name}
                      </td>
                      <td style={{ minWidth: '12rem' }}>
                        <QuotaBar approved={s.approved} quota={s.quota} />
                      </td>
                      <CountCells counts={s.counts} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </section>
        </>
      )}

      <section className="section">
        <h2>Applications by Status</h2>
        <div className="tabs" role="tablist" aria-label="Status Lists">
          {(['rejected', 'pending', 'approved'] as ListStatus[]).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              className="tab"
              aria-selected={tab === t}
              onClick={() => {
                setTab(t);
                setPage(1);
              }}
            >
              {STATUS_LABEL[t]}
              {data ? ` (${data.totals[t]})` : ''}
            </button>
          ))}
        </div>

        {list.error && !list.data ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : !list.data ? (
          <SkeletonBlock rows={4} height="2.5rem" />
        ) : list.data.items.length === 0 ? (
          <EmptyState title={`No ${STATUS_LABEL[tab]} Applications`} />
        ) : (
          <>
            <TableWrap label={`${STATUS_LABEL[tab]} Applications`}>
              <table>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Category</th>
                    <th>Stage</th>
                    <th>Status</th>
                    {tab === 'rejected' ? <th>Reason</th> : <th>Updated</th>}
                    {tab === 'rejected' ? (
                      <th>
                        <span className="sr-only">Call Back</span>
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name}</td>
                      <td>{row.category_name}</td>
                      <td>{row.stage_name}</td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                      {tab === 'rejected' ? (
                        <td>
                          <span className="cell-trunc" title={row.reject_reason ?? ''}>
                            {row.reject_reason ?? 'No Reason'}
                          </span>
                        </td>
                      ) : (
                        <td>{format_datetime(row.created_at)}</td>
                      )}
                      {tab === 'rejected' ? (
                        <td>
                          <button type="button" className="btn btn-sm" onClick={() => void call_back(row.id, row.name)}>
                            Call Back
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
            <Pagination page={list.data.page} page_size={list.data.page_size} total={list.data.total} onPage={setPage} />
          </>
        )}
      </section>
    </main>
  );
}
