import { admin_api } from '../api/admin';
import type { Category, EventItem } from '../api/types';
import { useAsync } from './useAsync';

export interface Catalog {
  events: EventItem[];
  categories: Category[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  event_name: (id: number) => string;
}

export function useCatalog(): Catalog {
  const events = useAsync(() => admin_api.events(), []);
  const categories = useAsync(() => admin_api.categories(), []);
  const list = events.data ?? [];
  return {
    events: list,
    categories: categories.data ?? [],
    loading: !events.data || !categories.data,
    error: events.error ?? categories.error,
    reload: () => {
      events.reload();
      categories.reload();
    },
    event_name: (id) => list.find((e) => e.id === id)?.name ?? 'Unknown Event',
  };
}
