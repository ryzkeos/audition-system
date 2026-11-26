import type { Category, EventItem } from '../api/types';
import { SelectField } from './Fields';

interface Props {
  events: EventItem[];
  categories: Category[];
  event_id: string;
  category_id: string;
  all?: boolean;
  onEvent: (event_id: string) => void;
  onCategory: (category_id: string) => void;
}

export function EventCategoryFilter({ events, categories, event_id, category_id, all = false, onEvent, onCategory }: Props) {
  const scoped = event_id ? categories.filter((c) => String(c.event_id) === event_id) : categories;
  return (
    <>
      <SelectField
        label="Audition Event"
        value={event_id}
        options={[...(all ? [{ value: '', label: 'All Events' }] : []), ...events.map((e) => ({ value: e.id, label: e.name }))]}
        onChange={(e) => onEvent(e.target.value)}
      />
      <SelectField
        label="Talent Category"
        value={category_id}
        options={[
          ...(all ? [{ value: '', label: 'All Categories' }] : []),
          ...scoped.map((c) => ({ value: c.id, label: c.name })),
        ]}
        onChange={(e) => onCategory(e.target.value)}
      />
    </>
  );
}
