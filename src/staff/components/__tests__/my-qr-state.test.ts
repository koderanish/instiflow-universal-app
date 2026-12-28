import { MY_QR_TIMEOUT_MS, myQrViewState, shouldRetryMyQr } from '../my-qr-state';

describe('myQrViewState', () => {
  it('shows the QR as soon as a token exists', () => {
    expect(
      myQrViewState({ status: 'success', data: 'tok', errorIsNotFound: false, elapsedMs: 0 }),
    ).toBe('ready');
    // Even if a refetch is hanging, a loaded token stays on screen.
    expect(
      myQrViewState({ status: 'pending', data: 'tok', errorIsNotFound: false, elapsedMs: 60_000 }),
    ).toBe('ready');
  });

  it('never spins past the timeout', () => {
    expect(
      myQrViewState({ status: 'pending', data: undefined, errorIsNotFound: false, elapsedMs: 100 }),
    ).toBe('loading');
    expect(
      myQrViewState({
        status: 'pending',
        data: undefined,
        errorIsNotFound: false,
        elapsedMs: MY_QR_TIMEOUT_MS,
      }),
    ).toBe('timeout');
    expect(
      myQrViewState({ status: 'pending', data: null, errorIsNotFound: false, elapsedMs: 45_000 }),
    ).toBe('timeout');
  });

  it('separates not-ready from a real error', () => {
    expect(
      myQrViewState({ status: 'error', data: undefined, errorIsNotFound: true, elapsedMs: 0 }),
    ).toBe('not-ready');
    expect(
      myQrViewState({ status: 'error', data: undefined, errorIsNotFound: false, elapsedMs: 0 }),
    ).toBe('error');
    expect(
      myQrViewState({ status: 'success', data: null, errorIsNotFound: false, elapsedMs: 0 }),
    ).toBe('not-ready');
  });
});

describe('shouldRetryMyQr', () => {
  it('retries a flaky first load once, then stops', () => {
    expect(shouldRetryMyQr(0, false)).toBe(true);
    expect(shouldRetryMyQr(1, false)).toBe(false);
    expect(shouldRetryMyQr(2, false)).toBe(false);
  });
  it('never retries a not-ready account', () => {
    expect(shouldRetryMyQr(0, true)).toBe(false);
  });
});
