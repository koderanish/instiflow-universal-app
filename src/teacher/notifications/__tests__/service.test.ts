/* eslint-disable import/first */
jest.mock('@teacher/api/services', () => ({ pushApi: { register: jest.fn(), remove: jest.fn() } }));
// The unified app now ships expo-notifications; this suite still exercises the unavailable-module fallback.
jest.mock('expo-notifications', () => {
  throw new Error('expo-notifications unavailable in this test');
});

import { pushApi } from '@teacher/api/services';
import { loadNotifications } from '../native';
import { usePushStore } from '../push-store';
import {
  checkPushPermission,
  disablePush,
  pushSupported,
  refreshPushIfAllowed,
  registerForPush,
  unregisterPush,
} from '../service';

const api = pushApi as unknown as { register: jest.Mock; remove: jest.Mock };

describe('push without expo-notifications installed (as in this app today)', () => {
  beforeEach(() => usePushStore.getState().reset());

  it('loads nothing and never throws', () => {
    expect(loadNotifications()).toBeNull();
    expect(pushSupported()).toBe(false);
  });

  it('turning on reports unavailable and leaves the server alone', async () => {
    await expect(registerForPush(7)).resolves.toBe('unavailable');
    expect(usePushStore.getState().permission).toBe('unavailable');
    expect(api.register).not.toHaveBeenCalled();
  });

  it('a silent refresh and a permission check only mark push unavailable', async () => {
    await refreshPushIfAllowed(7);
    expect(usePushStore.getState().permission).toBe('unavailable');
    usePushStore.getState().reset();
    await checkPushPermission(7);
    expect(usePushStore.getState().permission).toBe('unavailable');
  });

  it('sign out returns at once without calling the server when there is no token', async () => {
    await unregisterPush();
    expect(api.remove).not.toHaveBeenCalled();
    expect(usePushStore.getState().token).toBeNull();
  });

  it('sign out still clears the store when push cannot run', async () => {
    usePushStore.getState().set({ token: 'ExponentPushToken[abc]', registered: true });
    await unregisterPush();
    expect(api.remove).not.toHaveBeenCalled();
    expect(usePushStore.getState()).toMatchObject({ token: null, registered: false });
  });

  it('switching off remembers the choice and removes the token (best effort)', async () => {
    usePushStore.getState().set({ token: 'ExponentPushToken[abc]', registered: true });
    api.remove.mockRejectedValueOnce(new Error('offline'));
    await expect(disablePush(7)).resolves.toBeUndefined();
    expect(api.remove).toHaveBeenCalledWith('ExponentPushToken[abc]');
    expect(usePushStore.getState()).toMatchObject({ optedOut: true, registered: false });
  });
});
