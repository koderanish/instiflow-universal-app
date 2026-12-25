import { useCallback, useRef } from 'react';

export interface SubmitLock {
  /** Synchronous check for whether a submission is currently in flight. */
  isLocked: () => boolean;
  /** Acquires the lock synchronously; returns false if already locked. */
  acquire: () => boolean;
  /** Releases the lock (call in onSettled / finally). */
  release: () => void;
  /**
   * Runs `fn` under the synchronous lock and always releases on completion or error.
   * Returns `undefined` immediately without invoking `fn` if already locked.
   */
  run: <T>(fn: () => Promise<T> | T) => Promise<T | undefined>;
}

/**
 * Synchronous double-tap / rapid-resubmit guard backed by a ref.
 * Unlike React state (`isPending`), this blocks a second press within the same render frame.
 */
export function useSubmitLock(): SubmitLock {
  const lockedRef = useRef(false);

  const isLocked = useCallback(() => lockedRef.current, []);

  const acquire = useCallback(() => {
    if (lockedRef.current) return false;
    lockedRef.current = true;
    return true;
  }, []);

  const release = useCallback(() => {
    lockedRef.current = false;
  }, []);

  const run = useCallback(async <T,>(fn: () => Promise<T> | T): Promise<T | undefined> => {
    if (lockedRef.current) return undefined;
    lockedRef.current = true;
    try {
      return await fn();
    } finally {
      lockedRef.current = false;
    }
  }, []);

  return { isLocked, acquire, release, run };
}
