/**
 * My QR screen state. Pure so the "never an endless spinner" rule is
 * unit-tested: a pending fetch older than the limit becomes a clear
 * timeout message with retry, even if the request is still hanging
 * (slow network, paused offline fetch, endpoint never answering).
 */

export const MY_QR_TIMEOUT_MS = 10_000;

export type MyQrViewState = 'loading' | 'timeout' | 'error' | 'ready' | 'not-ready';

export interface MyQrQuerySnapshot {
  /** TanStack Query status. */
  status: 'pending' | 'error' | 'success';
  /** QR token when loaded. */
  data: string | null | undefined;
  /** Error was a 404: endpoint/account not set up yet, not a failure. */
  errorIsNotFound: boolean;
  /** Milliseconds since this fetch attempt started. */
  elapsedMs: number;
}

/** One automatic retry for a flaky first load; a 404 is not-ready, never retried. */
export function shouldRetryMyQr(failureCount: number, errorIsNotFound: boolean): boolean {
  return !errorIsNotFound && failureCount < 1;
}

export function myQrViewState(snapshot: MyQrQuerySnapshot): MyQrViewState {
  if (snapshot.data) return 'ready';
  if (snapshot.status === 'pending') {
    return snapshot.elapsedMs >= MY_QR_TIMEOUT_MS ? 'timeout' : 'loading';
  }
  if (snapshot.status === 'error') {
    return snapshot.errorIsNotFound ? 'not-ready' : 'error';
  }
  // Loaded successfully but no token: account not linked to a staff profile.
  return 'not-ready';
}
