import { useCallback, useEffect, useState } from 'react';
import { loadCatalog, type Catalog } from './database';

/** The learner's saved SQLCraft databases and their real schemas. */
export function useCatalog(store: string) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setCatalog(await loadCatalog(store));
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [store]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { catalog, refresh, error };
}
