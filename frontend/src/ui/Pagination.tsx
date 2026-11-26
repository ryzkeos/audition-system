import { Icon } from './Icon';

interface PaginationProps {
  page: number;
  page_size: number;
  total: number;
  onPage: (page: number) => void;
}

export function Pagination({ page, page_size, total, onPage }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / page_size));
  if (total <= page_size) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="muted ellipsis">
        Page {page} of {pages} ({total} Total)
      </span>
      <div className="pagination-nav">
        <button
          type="button"
          className="btn btn-quiet btn-icon btn-sm"
          aria-label="Previous Page"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <Icon name="chevron-left" />
        </button>
        <button
          type="button"
          className="btn btn-quiet btn-icon btn-sm"
          aria-label="Next Page"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
    </nav>
  );
}
