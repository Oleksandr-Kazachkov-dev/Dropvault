import { useCallback, useEffect, useState } from 'react';

interface Polled<T> {
  data?: T;
  error?: Error;
}

/**
 * Loads now, then again every `intervalMs` while the tab is visible, until
 * `isDone` says the answer is final. The next request is scheduled after the
 * previous one ends, so they never pile up. `load` and `isDone` must be stable
 * (useCallback or module level); a new one restarts the loop.
 */
export function usePolling<T>(
  load: (signal: AbortSignal) => Promise<T>,
  intervalMs: number,
  isDone?: (data: T) => boolean,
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
          if (isDone?.(data)) return;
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
  }, [load, intervalMs, isDone, version]);

  const refresh = useCallback(() => setVersion((current) => current + 1), []);
  return { ...result, refresh };
}
