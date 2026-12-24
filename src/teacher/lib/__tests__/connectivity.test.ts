import { isConnectivityFailure, useConnectivityStore } from '../connectivity';

describe('connectivity', () => {
  it('only treats network failures as offline', () => {
    expect(isConnectivityFailure({ isNetworkError: true })).toBe(true);
    expect(isConnectivityFailure({ isNetworkError: false })).toBe(false);
    expect(isConnectivityFailure(new Error('boom'))).toBe(false);
    expect(isConnectivityFailure(null)).toBe(false);
  });

  it('tracks offline state', () => {
    useConnectivityStore.getState().setOffline(true);
    expect(useConnectivityStore.getState().offline).toBe(true);
    useConnectivityStore.getState().setOffline(false);
    expect(useConnectivityStore.getState().offline).toBe(false);
  });
});
