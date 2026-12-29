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
  app_build: '42',
  push_status: 'granted' as const,
  push_error: null,
  role: 'driver' as const,
};

const presencePayload = {
  ...payload,
  token: null,
  push_status: 'token_failed' as const,
  push_error: 'No FCM in build',
  role: 'parent' as const,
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
    mockPost.mockRejectedValueOnce({ status: 404 }).mockResolvedValueOnce({});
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

  it('presence (null token) registers on the primary endpoint only', async () => {
    mockPost.mockResolvedValue({});
    await expect(registerDevice(presencePayload, 'parent')).resolves.toBe(true);
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledWith('/notifications/push-token', presencePayload);
  });

  it('presence never falls back to legacy token endpoints', async () => {
    mockPost.mockRejectedValue({ status: 404 });
    await expect(registerDevice(presencePayload, 'parent')).resolves.toBe(false);
    const paths = mockPost.mock.calls.map((call) => call[0]);
    expect(paths).not.toContain('/parent/push-token');
    expect(paths).not.toContain('/teacher/push-token');
    expect(paths[0]).toBe('/notifications/push-token');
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

describe('unregisterDevice presence-only', () => {
  it('DELETEs primary with null token, no legacy call', async () => {
    mockRequest.mockResolvedValue({});
    await unregisterDevice(presencePayload, 'parent');
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledWith({
      path: '/notifications/push-token',
      method: 'DELETE',
      body: presencePayload,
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

  it('fetchInbox parses the live backend inbox rows', async () => {
    // Backend: { success: true, data: [...], unread_count } — the client
    // unwraps data, so fetchInbox receives this array.
    mockGet.mockResolvedValueOnce([
      { id: 15, title: 'School closed', message: 'Holiday tomorrow', category: 'notices', read: false, read_at: null, created_at: '2026-12-29T08:00:00.000Z' },
      { id: 14, title: 'Fees due', message: 'Pay by Friday', category: 'fees', read: true, read_at: '2026-12-29T09:00:00.000Z', created_at: '2026-12-28T08:00:00.000Z' },
    ]);
    await expect(fetchInbox()).resolves.toEqual([
      { id: '15', title: 'School closed', body: 'Holiday tomorrow', category: 'notices', createdAt: '2026-12-29T08:00:00.000Z', read: false },
      { id: '14', title: 'Fees due', body: 'Pay by Friday', category: 'fees', createdAt: '2026-12-28T08:00:00.000Z', read: true },
    ]);
    expect(mockGet).toHaveBeenCalledWith('/notifications/inbox', { limit: 50 });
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
