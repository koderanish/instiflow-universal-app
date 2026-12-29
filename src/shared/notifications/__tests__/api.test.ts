/* eslint-disable import/first */
const mockPost = jest.fn();
const mockGet = jest.fn();
const mockPatch = jest.fn();
const mockRequest = jest.fn();
jest.mock('@teacher/api/services', () => ({
  apiClient: {
    post: (...args: unknown[]) => mockPost(...args),
    get: (...args: unknown[]) => mockGet(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
    request: (...args: unknown[]) => mockRequest(...args),
  },
}));
jest.mock('@parent/stores/prefs-store', () => ({
  usePrefsStore: { getState: () => ({ notifications: { notices: true, bus: false } }) },
}));

import { fetchInbox, markInboxRead, registerDevice, unregisterDevice } from '../api';

const payload = {
  token: 'ExponentPushToken[abc123]',
  platform: 'android' as const,
  device_id: 'dev-1',
  device_name: 'Pixel 8',
  app_version: '1.0.0',
};

beforeEach(() => {
  mockPost.mockReset();
  mockGet.mockReset();
  mockPatch.mockReset();
  mockRequest.mockReset();
});

describe('registerDevice', () => {
  it('uses POST /notifications/push-token first', async () => {
    mockPost.mockResolvedValue({});
    await expect(registerDevice(payload, 'support')).resolves.toBe(true);
    expect(mockPost).toHaveBeenCalledWith('/notifications/push-token', payload);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it('falls back to the legacy staff endpoint on an older backend', async () => {
    mockPost
      .mockRejectedValueOnce({ status: 404 })
      .mockResolvedValueOnce({});
    await expect(registerDevice(payload, 'bus_attendant')).resolves.toBe(true);
    expect(mockPost).toHaveBeenLastCalledWith('/teacher/push-token', {
      token: payload.token,
      platform: 'android',
      device_id: 'dev-1',
    });
  });

  it('parent fallback keeps saved category prefs', async () => {
    mockPost.mockRejectedValueOnce({ status: 405 }).mockResolvedValueOnce({});
    await expect(registerDevice(payload, 'parent')).resolves.toBe(true);
    expect(mockPost).toHaveBeenLastCalledWith(
      '/parent/push-token',
      expect.objectContaining({ prefs: { notices: true, bus: false } }),
    );
  });

  it('does not fall back on auth/server errors; failure is quiet', async () => {
    mockPost.mockRejectedValue({ status: 500 });
    await expect(registerDevice(payload, 'admin')).resolves.toBe(false);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });
});

describe('unregisterDevice', () => {
  it('DELETEs push-token with the same body, plus legacy shape', async () => {
    mockRequest.mockResolvedValue({});
    await unregisterDevice(payload, 'driver');
    expect(mockRequest).toHaveBeenCalledWith({
      path: '/notifications/push-token',
      method: 'DELETE',
      body: payload,
    });
    expect(mockRequest).toHaveBeenCalledWith({
      path: '/teacher/push-token',
      method: 'DELETE',
      body: { token: payload.token },
    });
  });
});

describe('inbox api', () => {
  it('fetchInbox parses /notifications/inbox and falls back to /notices', async () => {
    mockGet.mockResolvedValueOnce({ items: [{ id: 1, title: 'Hi', message: 'There' }] });
    await expect(fetchInbox()).resolves.toMatchObject([{ id: '1', title: 'Hi' }]);

    mockGet
      .mockRejectedValueOnce({ status: 404 })
      .mockResolvedValueOnce([{ id: 2, title: 'Notice', content: 'Body' }]);
    await expect(fetchInbox()).resolves.toMatchObject([{ id: '2', title: 'Notice' }]);
    expect(mockGet).toHaveBeenLastCalledWith('/notices', { limit: 50 });
  });

  it('markInboxRead posts { ids } to /notifications/inbox/read, never throws', async () => {
    mockPost.mockResolvedValue({});
    await expect(markInboxRead('5')).resolves.toBeUndefined();
    expect(mockPost).toHaveBeenCalledWith('/notifications/inbox/read', { ids: [5] });
    mockPost.mockRejectedValue({ status: 500 });
    await expect(markInboxRead('abc')).resolves.toBeUndefined();
    expect(mockPost).toHaveBeenLastCalledWith('/notifications/inbox/read', { ids: ['abc'] });
  });
});
