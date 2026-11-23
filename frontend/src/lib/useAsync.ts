import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../api/client';

export interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
  set_data: (next: T) => void;
}

export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]): AsyncState<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const latest = useRef(0);
  const loader = useRef(load);
  loader.current = load;

  useEffect(() => {
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    loader
      .current()
      .then((value) => {
        if (id !== latest.current) return;
        setData(value);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (id !== latest.current) return;
        setError(err instanceof ApiError ? err.message : 'something went wrong');
        setLoading(false);
      });
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const set_data = useCallback((next: T) => setData(next), []);
  return { data, error, loading, reload, set_data };
}
