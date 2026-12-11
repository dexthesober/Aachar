import { useEffect, useState } from 'react';
import { useStore } from '../store/useStore';

export function useHasHydrated(): boolean {
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    const persistApi = useStore.persist;
    if (!persistApi || persistApi.hasHydrated()) {
      setHasHydrated(true);
      return;
    }
    const unsub = persistApi.onFinishHydration(() => {
      setHasHydrated(true);
    });
    setHasHydrated(true);
    return () => {
      unsub?.();
    };
  }, []);

  return hasHydrated;
}
