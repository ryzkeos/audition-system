import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${pad(m + 1)}-${pad(d)}`;
}

function parse(value: string): { y: number; m: number; d: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const check = new Date(y, m, d);
  if (check.getFullYear() !== y || check.getMonth() !== m || check.getDate() !== d) return null;
  return { y, m, d };
}

export function CalendarPopup({
  value,
  onPick,
  onClose,
}: {
  value: string;
  onPick: (date: string) => void;
  onClose: () => void;
}) {
  const today = new Date();
  const selected = parse(value);
  const [view, setView] = useState({ y: selected?.y ?? today.getFullYear(), m: selected?.m ?? today.getMonth() });
  const root = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function on_key(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    }
    function on_down(event: MouseEvent) {
      const host = root.current?.parentElement;
      if (host && !host.contains(event.target as Node)) onClose();
    }
    document.addEventListener('keydown', on_key, true);
    document.addEventListener('mousedown', on_down);
    root.current?.querySelector<HTMLElement>('[data-selected="true"], [data-today="true"], .cal-day')?.focus();
    return () => {
      document.removeEventListener('keydown', on_key, true);
      document.removeEventListener('mousedown', on_down);
    };
  }, [onClose]);

  const first_weekday = new Date(view.y, view.m, 1).getDay();
  const days_in_month = new Date(view.y, view.m + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: first_weekday }, () => null),
    ...Array.from({ length: days_in_month }, (_, i) => i + 1),
  ];

  function shift(delta: number) {
    const next = new Date(view.y, view.m + delta, 1);
    setView({ y: next.getFullYear(), m: next.getMonth() });
  }

  const years = Array.from({ length: 131 }, (_, i) => today.getFullYear() + 10 - i);

  return (
    <div className="cal-pop" ref={root} role="dialog" aria-label="Choose a Date">
      <div className="cal-head">
        <button type="button" className="btn btn-quiet btn-icon btn-sm" aria-label="Previous Month" onClick={() => shift(-1)}>
          <Icon name="chevron-left" />
        </button>
        <div className="cal-title">
          <span>{MONTHS[view.m]}</span>
          <select
            className="cal-year"
            aria-label="Year"
            value={view.y}
            onChange={(e) => setView({ ...view, y: Number(e.target.value) })}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <button type="button" className="btn btn-quiet btn-icon btn-sm" aria-label="Next Month" onClick={() => shift(1)}>
          <Icon name="chevron-right" />
        </button>
      </div>
      <div className="cal-grid" role="grid">
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal-weekday" role="columnheader">
            {w}
          </span>
        ))}
        {cells.map((day, index) =>
          day === null ? (
            <span key={`e${index}`} />
          ) : (
            <button
              key={day}
              type="button"
              className="cal-day"
              data-selected={selected && selected.y === view.y && selected.m === view.m && selected.d === day ? 'true' : undefined}
              data-today={today.getFullYear() === view.y && today.getMonth() === view.m && today.getDate() === day ? 'true' : undefined}
              onClick={() => onPick(iso(view.y, view.m, day))}
            >
              {day}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
