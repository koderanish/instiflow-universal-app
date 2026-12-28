import { ApiError } from '@staff/api/client';

import {
  boardingQueueKey,
  itemsForIdentity,
  useBoardingQueueStore,
  type QueuedBoardingItem,
} from '../boarding-queue';

const item = (overrides: Partial<QueuedBoardingItem> = {}): QueuedBoardingItem => ({
  key: 'k1',
  clientId: 'c1',
  userId: '7',
  schoolId: '3',
  busId: 'bus-1',
  tripId: 'trip-9',
  routeId: 'route-2',
  stopId: 'stop-1',
  stopName: 'Koilwar',
  markedByName: 'Ramesh Kumar',
  studentId: '55',
  studentName: 'Aarav Sharma',
  direction: 'pickup',
  status: 'boarded',
  recordedAt: '2026-12-29T02:00:00.000Z',
  queuedAt: '2026-12-29T02:00:00.000Z',
  attempts: 0,
  lastError: null,
  ...overrides,
});

describe('boarding queue identity binding', () => {
  beforeEach(() => {
    useBoardingQueueStore.setState({
      items: [],
      syncing: false,
      hydrated: true,
    });
  });

  it('keys items by attendant, school, bus, trip, student, direction and day', () => {
    const key = boardingQueueKey(item());
    expect(key).toContain('7_3_bus-1_trip-9_55_pickup_2026-12-29');
    expect(boardingQueueKey(item({ userId: '8' }))).not.toBe(key);
    expect(boardingQueueKey(item({ schoolId: '4' }))).not.toBe(key);
    expect(boardingQueueKey(item({ busId: 'bus-2' }))).not.toBe(key);
    expect(boardingQueueKey(item({ tripId: 'trip-10' }))).not.toBe(key);
    expect(boardingQueueKey(item({ direction: 'drop' }))).not.toBe(key);
    // A correction in the same direction replaces the queued mark.
    expect(boardingQueueKey(item({ status: 'absent' }))).toBe(key);
  });

  it('only the same attendant and school can sync queued marks', () => {
    const items = [item(), item({ key: 'k2', userId: '8' }), item({ key: 'k3', schoolId: '4' })];
    expect(itemsForIdentity(items, { userId: '7', schoolId: '3' })).toHaveLength(1);
  });

  it('flush skips other identities and keeps their items queued', async () => {
    const store = useBoardingQueueStore;
    store.setState({ items: [item(), item({ key: 'k2', userId: '8' })] });
    const sent: string[] = [];
    const result = await store.getState().flush({ userId: '7', schoolId: '3' }, async (queued) => {
      sent.push(queued.key);
    });
    expect(result).toEqual({ synced: 1, failed: 0, skipped: 1 });
    expect(sent).toEqual(['k1']);
    expect(store.getState().items.map((i) => i.key)).toEqual(['k2']);
  });

  it('a corrected offline mark replaces the queued one, so only the latest syncs', async () => {
    const store = useBoardingQueueStore;
    const base = item();
    const {
      key: _key,
      queuedAt: _queuedAt,
      attempts: _attempts,
      lastError: _lastError,
      ...input
    } = base;
    await store.getState().enqueue(input);
    await store.getState().enqueue({ ...input, status: 'absent', clientId: 'c2' });
    expect(store.getState().items).toHaveLength(1);
    expect(store.getState().items[0]?.status).toBe('absent');
    expect(store.getState().items[0]?.clientId).toBe('c2');
  });

  it('a server-rejected mark stays queued as failed for retry or discard', async () => {
    const store = useBoardingQueueStore;
    store.setState({ items: [item()] });
    const result = await store.getState().flush({ userId: '7', schoolId: '3' }, async () => {
      throw new ApiError(422, 'Student is not on this bus');
    });
    expect(result).toEqual({ synced: 0, failed: 1, skipped: 0 });
    expect(store.getState().items).toHaveLength(1);
    expect(store.getState().items[0]?.attempts).toBe(1);
    expect(store.getState().items[0]?.lastError).toBeTruthy();
    const retry = await store
      .getState()
      .flush({ userId: '7', schoolId: '3' }, async () => undefined);
    expect(retry.synced).toBe(1);
    expect(store.getState().items).toHaveLength(0);
  });

  it('a connectivity failure keeps marks queued without marking them failed', async () => {
    const store = useBoardingQueueStore;
    store.setState({ items: [item()] });
    const result = await store.getState().flush({ userId: '7', schoolId: '3' }, async () => {
      throw new ApiError(0, 'offline', { code: 'network_error' });
    });
    expect(result.failed).toBe(1);
    expect(store.getState().items).toHaveLength(1);
    expect(store.getState().items[0]?.lastError).toBeNull();
  });
});
