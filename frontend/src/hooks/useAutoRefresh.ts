import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Keeps a page in sync with the backend without a browser refresh.
 *
 * - runs the loader whenever the dependencies change (initial load included)
 * - re-runs it on a timer, when the tab regains focus and when the browser
 *   comes back online, so changes made elsewhere appear on their own
 * - exposes refresh() for the manual refresh button
 *
 * Background runs are marked so a page can keep its table on screen instead of
 * flashing a loading state: use isBackgroundRefresh() inside the loader.
 */

let backgroundDepth = 0;

/** True while a silent (timer / focus / manual) reload is in flight. */
export function isBackgroundRefresh() {
  return backgroundDepth > 0;
}

const DEFAULT_INTERVAL_MS = 15_000;

export function useAutoRefresh(
  load: () => void | Promise<void>,
  deps: unknown[] = [],
  options: { intervalMs?: number; enabled?: boolean } = {},
) {
  const { intervalMs = DEFAULT_INTERVAL_MS, enabled = true } = options;
  const loadRef = useRef(load);
  loadRef.current = load;
  const inFlight = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  const run = useCallback(async (silent: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    if (silent) {
      backgroundDepth += 1;
      setRefreshing(true);
    }
    try {
      await loadRef.current();
    } finally {
      if (silent) {
        backgroundDepth = Math.max(0, backgroundDepth - 1);
        setRefreshing(false);
      }
      inFlight.current = false;
    }
  }, []);

  /** Manual refresh — reloads this page's data only. */
  const refresh = useCallback(() => {
    void run(true);
  }, [run]);

  // Foreground load whenever the inputs change.
  useEffect(() => {
    void run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  // Background sync: timer + focus + visibility + reconnect.
  useEffect(() => {
    if (!enabled) return;
    const silent = () => {
      if (document.visibilityState === 'hidden') return;
      void run(true);
    };
    const timer = setInterval(silent, intervalMs);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run(true);
    };
    window.addEventListener('focus', silent);
    window.addEventListener('online', silent);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', silent);
      window.removeEventListener('online', silent);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, intervalMs, run]);

  return { refresh, refreshing };
}
