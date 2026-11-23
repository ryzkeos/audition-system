import { useEffect, useState } from 'react';
import { admin_api } from '../../api/admin';
import type { AdminApplicant, ApplicantQuery, Status } from '../../api/types';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { FlagMark, StatusBadge, TableWrap } from '../../ui/Bits';
import { FloatField } from '../../ui/FloatField';
import { SelectField } from '../../ui/Fields';
import { Icon } from '../../ui/Icon';
import { Pagination } from '../../ui/Pagination';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { ApplicantDetailModal } from './ApplicantDetailModal';
import { BulkRejectDialog } from './BulkDialogs';

const PAGE_SIZE = 15;

const COLUMNS: Array<{ key: string; label: string; sort?: string; num?: boolean }> = [
  { key: 'name', label: 'name', sort: 'name' },
  { key: 'email', label: 'email' },
  { key: 'talent', label: 'talent' },
  { key: 'category', label: 'category' },
  { key: 'stage', label: 'stage' },
  { key: 'status', label: 'status', sort: 'status' },
  { key: 'score', label: 'score', sort: 'score', num: true },
  { key: 'slot', label: 'audition slot' },
  { key: 'created', label: 'applied', sort: 'created_at' },
];

export function ApplicantsPage() {
  const toast = useToast();
  const categories = useAsync(() => admin_api.categories(), []);
  const [category_id, setCategoryId] = useState('');
  const [status, setStatus] = useState<Status | ''>('');
  const [flagged, setFlagged] = useState<'' | 'true' | 'false'>('');
  const [q_input, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('created_at');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [detail_id, setDetailId] = useState<number | null>(null);
  const [reject_many, setRejectMany] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(q_input), 300);
    return () => window.clearTimeout(timer);
  }, [q_input]);

  useEffect(() => setPage(1), [category_id, status, flagged, q, sort, dir]);

  const query: ApplicantQuery = {
    category_id: category_id ? Number(category_id) : undefined,
    status,
    flagged: flagged === '' ? '' : flagged === 'true',
    q,
    sort,
    dir,
  };

  const list = useAsync(
    () => admin_api.applicants({ ...query, page, page_size: PAGE_SIZE }),
    [category_id, status, flagged, q, sort, dir, page],
  );

  function sort_by(key: string) {
    if (sort === key) setDir(dir === 'asc' ? 'desc' : 'asc');
    else {
      setSort(key);
      setDir('asc');
    }
  }

  function toggle(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const rows: AdminApplicant[] = list.data?.items ?? [];
  const all_selected = rows.length > 0 && rows.every((r) => selected.has(r.id));

  function toggle_all() {
    setSelected((current) => {
      const next = new Set(current);
      if (all_selected) rows.forEach((r) => next.delete(r.id));
      else rows.forEach((r) => next.add(r.id));
      return next;
    });
  }

  async function bulk(action: 'approve' | 'flag', flag?: boolean) {
    try {
      const result = await admin_api.bulk({ ids: [...selected], action, flagged: flag });
      toast.push('success', `${result.processed} applicants updated`);
      setSelected(new Set());
      list.reload();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'something went wrong');
    }
  }

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>applicants</h1>
        <a className="btn btn-quiet" href={admin_api.applicants_csv_url(query)} download="applicants.csv">
          <Icon name="download" /> export csv
        </a>
      </div>

      <div className="toolbar">
        <FloatField label="search name, talent or email" type="search" value={q_input} onChange={(e) => setQInput(e.target.value)} />
        <SelectField
          label="category"
          value={category_id}
          options={[{ value: '', label: 'all categories' }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))]}
          onChange={(e) => setCategoryId(e.target.value)}
        />
        <SelectField
          label="status"
          value={status}
          options={[
            { value: '', label: 'all statuses' },
            { value: 'pending', label: 'pending' },
            { value: 'approved', label: 'approved' },
            { value: 'rejected', label: 'rejected' },
            { value: 'withdrawn', label: 'withdrawn' },
          ]}
          onChange={(e) => setStatus(e.target.value as Status | '')}
        />
        <SelectField
          label="flag"
          value={flagged}
          options={[
            { value: '', label: 'any' },
            { value: 'true', label: 'flagged only' },
            { value: 'false', label: 'not flagged' },
          ]}
          onChange={(e) => setFlagged(e.target.value as '' | 'true' | 'false')}
        />
      </div>

      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <SkeletonBlock rows={6} height="2.5rem" />
      ) : rows.length === 0 ? (
        <EmptyState title="no applicants found" hint="try clearing the filters" />
      ) : (
        <>
          <TableWrap label="applicants table">
            <table aria-busy={list.loading ? 'true' : undefined}>
              <thead>
                <tr>
                  <th>
                    <input type="checkbox" checked={all_selected} onChange={toggle_all} aria-label="select all on this page" />
                  </th>
                  {COLUMNS.map((col) => (
                    <th key={col.key} className={col.num ? 'num' : undefined} aria-sort={col.sort && sort === col.sort ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                      {col.sort ? (
                        <button type="button" className="sort-btn" onClick={() => sort_by(col.sort as string)}>
                          {col.label}
                          {sort === col.sort ? <Icon name={dir === 'asc' ? 'up' : 'down'} size={14} /> : null}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  ))}
                  <th>flag</th>
                  <th>
                    <span className="sr-only">actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                        aria-label={`select ${row.name}`}
                      />
                    </td>
                    <td>
                      <span className="cell-trunc" title={row.name}>
                        {row.name}
                      </span>
                    </td>
                    <td>
                      <span className="cell-trunc" title={row.email}>
                        {row.email}
                      </span>
                    </td>
                    <td>
                      <span className="cell-trunc" title={row.talent}>
                        {row.talent}
                      </span>
                    </td>
                    <td>{row.category_name}</td>
                    <td>{row.stage_name}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="num">{format_score(row.score)}</td>
                    <td>{row.audition_slot ? format_datetime(row.audition_slot) : 'not set'}</td>
                    <td>{format_datetime(row.created_at)}</td>
                    <td>{row.is_flagged === 1 ? <FlagMark flagged /> : <span className="muted">no</span>}</td>
                    <td>
                      <button type="button" className="btn btn-sm btn-quiet" onClick={() => setDetailId(row.id)}>
                        open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <Pagination page={list.data.page} page_size={list.data.page_size} total={list.data.total} onPage={setPage} />
        </>
      )}

      {selected.size > 0 ? (
        <div className="bulk-bar" role="region" aria-label="bulk actions">
          <strong>{selected.size} selected</strong>
          <button type="button" className="btn btn-sm" onClick={() => void bulk('approve')}>
            approve
          </button>
          <button type="button" className="btn btn-sm btn-danger" onClick={() => setRejectMany(true)}>
            reject
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk('flag', true)}>
            flag
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk('flag', false)}>
            unflag
          </button>
          <button type="button" className="btn btn-sm btn-quiet" onClick={() => setSelected(new Set())}>
            clear
          </button>
        </div>
      ) : null}

      {detail_id !== null ? (
        <ApplicantDetailModal id={detail_id} onClose={() => setDetailId(null)} onChanged={list.reload} />
      ) : null}
      {reject_many ? (
        <BulkRejectDialog
          ids={[...selected]}
          onClose={() => setRejectMany(false)}
          onDone={(m) => {
            toast.push('success', m);
            setSelected(new Set());
            list.reload();
          }}
        />
      ) : null}
    </main>
  );
}
