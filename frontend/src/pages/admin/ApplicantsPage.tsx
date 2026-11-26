import { useEffect, useState } from 'react';
import { admin_api } from '../../api/admin';
import type { AdminApplicant, ApplicantQuery, Status } from '../../api/types';
import { format_datetime, format_score } from '../../lib/format';
import { useAsync } from '../../lib/useAsync';
import { useCatalog } from '../../lib/useCatalog';
import { EventCategoryFilter } from '../../ui/EventCategoryFilter';
import { SearchBar } from '../../ui/SearchBar';
import { FlagMark, StatusBadge, TableWrap } from '../../ui/Bits';
import { SelectField } from '../../ui/Fields';
import { Icon } from '../../ui/Icon';
import { Pagination } from '../../ui/Pagination';
import { EmptyState, ErrorState, SkeletonBlock } from '../../ui/States';
import { useToast } from '../../ui/ToastProvider';
import { ApplicantDetailModal } from './ApplicantDetailModal';
import { BulkRejectDialog } from './BulkDialogs';

const PAGE_SIZE = 15;

const COLUMNS: Array<{ key: string; label: string; sort?: string; num?: boolean; c?: boolean }> = [
  { key: 'name', label: 'Name', sort: 'name' },
  { key: 'email', label: 'Email' },
  { key: 'talent', label: 'Talent' },
  { key: 'event', label: 'Event' },
  { key: 'category', label: 'Category' },
  { key: 'stage', label: 'Stage', c: true },
  { key: 'status', label: 'Status', sort: 'status', c: true },
  { key: 'score', label: 'Score', sort: 'score', num: true, c: true },
  { key: 'slot', label: 'Audition Slot', c: true },
  { key: 'created', label: 'Applied', sort: 'created_at', c: true },
];

export function ApplicantsPage() {
  const toast = useToast();
  const catalog = useCatalog();
  const [filters_open, setFiltersOpen] = useState(false);
  const [event_id, setEventId] = useState('');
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

  useEffect(() => setPage(1), [event_id, category_id, status, flagged, q, sort, dir]);

  const query: ApplicantQuery = {
    event_id: event_id ? Number(event_id) : undefined,
    category_id: category_id ? Number(category_id) : undefined,
    status,
    flagged: flagged === '' ? '' : flagged === 'true',
    q,
    sort,
    dir,
  };

  const list = useAsync(
    () => admin_api.applicants({ ...query, page, page_size: PAGE_SIZE }),
    [event_id, category_id, status, flagged, q, sort, dir, page],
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
      toast.push('success', `${result.processed} Applicants Updated`);
      setSelected(new Set());
      list.reload();
    } catch (err) {
      toast.push('error', err instanceof Error ? err.message : 'Something Went Wrong');
    }
  }

  return (
    <main className="page page-wide">
      <div className="page-head">
        <h1>Applicants</h1>
        <a className="btn btn-quiet" href={admin_api.applicants_csv_url(query)} download="applicants.csv">
          <Icon name="download" /> Export CSV
        </a>
      </div>

      <SearchBar
        label="Search Name, Talent or Email"
        value={q_input}
        onChange={setQInput}
        filter_count={[event_id, category_id, status, flagged].filter(Boolean).length}
        filters_open={filters_open}
        onToggleFilters={() => setFiltersOpen((v) => !v)}
        filters={
          <>
            <EventCategoryFilter
              all
              events={catalog.events}
              categories={catalog.categories}
              event_id={event_id}
              category_id={category_id}
              onEvent={(value) => {
                setEventId(value);
                setCategoryId('');
              }}
              onCategory={setCategoryId}
            />
            <SelectField
              label="Status"
              value={status}
              options={[
                { value: '', label: 'All Statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
                { value: 'withdrawn', label: 'Withdrawn' },
              ]}
              onChange={(e) => setStatus(e.target.value as Status | '')}
            />
            <SelectField
              label="Flag"
              value={flagged}
              options={[
                { value: '', label: 'Any' },
                { value: 'true', label: 'Flagged Only' },
                { value: 'false', label: 'Not Flagged' },
              ]}
              onChange={(e) => setFlagged(e.target.value as '' | 'true' | 'false')}
            />
          </>
        }
      />

      {list.error && !list.data ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <SkeletonBlock rows={6} height="2.5rem" />
      ) : rows.length === 0 ? (
        <EmptyState title="No Applicants Found" hint="Try Clearing the Filters" />
      ) : (
        <>
          <TableWrap label="Applicants Table">
            <table aria-busy={list.loading ? 'true' : undefined}>
              <thead>
                <tr>
                  <th className="c">
                    <input type="checkbox" checked={all_selected} onChange={toggle_all} aria-label="Select All on This Page" />
                  </th>
                  {COLUMNS.map((col) => (
                    <th key={col.key} className={col.c || col.num ? 'c' : undefined} aria-sort={col.sort && sort === col.sort ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}>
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
                  <th className="c">Flag</th>
                  <th className="act">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="c">
                      <input
                        type="checkbox"
                        checked={selected.has(row.id)}
                        onChange={() => toggle(row.id)}
                        aria-label={`Select ${row.name}`}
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
                    <td>{row.event_name}</td>
                    <td>{row.category_name}</td>
                    <td className="c">{row.stage_name}</td>
                    <td className="c">
                      <StatusBadge status={row.status} />
                    </td>
                    <td className="c">{format_score(row.score)}</td>
                    <td className="c">{row.audition_slot ? format_datetime(row.audition_slot) : 'Not Set'}</td>
                    <td className="c">{format_datetime(row.created_at)}</td>
                    <td className="c">{row.is_flagged === 1 ? <FlagMark flagged /> : <span className="muted">No</span>}</td>
                    <td className="act">
                      <button type="button" className="btn btn-sm btn-quiet" onClick={() => setDetailId(row.id)}>
                        Open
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
        <div className="bulk-bar" role="region" aria-label="Bulk Actions">
          <strong>{selected.size} Selected</strong>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => void bulk('approve')}>
              Approve
            </button>
            <button type="button" className="btn btn-sm btn-danger" onClick={() => setRejectMany(true)}>
              Reject
            </button>
            <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk('flag', true)}>
              Flag
            </button>
            <button type="button" className="btn btn-sm btn-quiet" onClick={() => void bulk('flag', false)}>
              Unflag
            </button>
            <button type="button" className="btn btn-sm btn-quiet" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </div>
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
