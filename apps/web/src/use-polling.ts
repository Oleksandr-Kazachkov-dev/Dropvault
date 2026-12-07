import { useCallback, useEffect, useState } from 'react';

interface Polled<T> {
  data?: T;
  error?: Error;
}

/**
 * Loads now, then again every `intervalMs` while the tab is visible. The next
 * request is scheduled after the previous one ends, so they never pile up.
 * `load` must be stable (useCallback); a new one restarts the loop.
 */
export function usePolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  intervalMs: number,
): Polled<T> & { refresh: () => void } {
  const [result, setResult] = useState<Polled<T>>({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    async function run(isFirst: boolean) {
      if (isFirst || document.visibilityState === 'visible') {
        try {
          const data = await load(controller.signal);
          if (!controller.signal.aborted) setResult({ data });
        } catch (error) {
          if (!controller.signal.aborted) {
            // Keep showing the last good answer next to the error.
            setResult(({ data }) => ({ data, error: error as Error }));
          }
        }
      }
      if (!controller.signal.aborted) {
        timer = window.setTimeout(() => void run(false), intervalMs);
      }
    }

    void run(true);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [load, intervalMs, version]);

  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  return { ...result, refresh };
}
