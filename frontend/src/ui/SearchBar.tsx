import { useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

interface SearchBarProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  filters?: ReactNode;
  filter_count?: number;
  filters_open?: boolean;
  onToggleFilters?: () => void;
}

export function SearchBar({ label, value, onChange, filters, filter_count = 0, filters_open = false, onToggleFilters }: SearchBarProps) {
  const input = useRef<HTMLInputElement | null>(null);
  return (
    <div className="search-block">
      <div className="search-row">
        <div className="search-field">
          <input
            ref={input}
            type="search"
            aria-label={label}
            placeholder={label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <button type="button" className="field-btn" aria-label="Search" onClick={() => input.current?.focus()}>
            <Icon name="search" />
          </button>
        </div>
        {onToggleFilters ? (
          <button
            type="button"
            className="btn btn-quiet search-filter"
            aria-expanded={filters_open}
            onClick={onToggleFilters}
          >
            <Icon name="filter" />
            <span>Filter{filter_count > 0 ? ` (${filter_count})` : ''}</span>
          </button>
        ) : null}
      </div>
      {filters_open && filters ? <div className="filter-panel">{filters}</div> : null}
    </div>
  );
}
