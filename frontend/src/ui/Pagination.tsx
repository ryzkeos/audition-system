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
    <nav className="pagination" aria-label="pagination">
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label="previous page"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <Icon name="chevron-left" />
      </button>
      <span className="muted">
        page {page} of {pages} ({total} total)
      </span>
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label="next page"
        disabled={page >= pages}
        onClick={() => onPage(page + 1)}
      >
        <Icon name="chevron-right" />
      </button>
    </nav>
  );
}
