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
  studentId: '55',
  studentName: 'Aarav Sharma',
  status: 'boarded',
  recordedAt: '2026-12-28T08:00:00.000Z',
  queuedAt: '2026-12-28T08:00:00.000Z',
  ...overrides,
});

describe('boarding queue identity binding', () => {
  it('keys items by user, school, bus, trip, student and day', () => {
    const key = boardingQueueKey(item());
    expect(key).toContain('7_3_bus-1_trip-9_55_boarded_2026-12-28');
    expect(boardingQueueKey(item({ userId: '8' }))).not.toBe(key);
    expect(boardingQueueKey(item({ schoolId: '4' }))).not.toBe(key);
    expect(boardingQueueKey(item({ busId: 'bus-2' }))).not.toBe(key);
    expect(boardingQueueKey(item({ tripId: 'trip-10' }))).not.toBe(key);
  });

  it('only the same user and school can sync queued marks', () => {
    const items = [item(), item({ key: 'k2', userId: '8' }), item({ key: 'k3', schoolId: '4' })];
    expect(itemsForIdentity(items, { userId: '7', schoolId: '3' })).toHaveLength(1);
  });

  it('flush skips other identities and keeps their items queued', async () => {
    const store = useBoardingQueueStore;
    store.setState({ items: [item(), item({ key: 'k2', userId: '8' })], syncing: false, hydrated: true });
    const sent: string[] = [];
    const result = await store.getState().flush({ userId: '7', schoolId: '3' }, async (queued) => {
      sent.push(queued.key);
    });
    expect(result).toEqual({ synced: 1, failed: 0, skipped: 1 });
    expect(sent).toEqual(['k1']);
    expect(store.getState().items.map((i) => i.key)).toEqual(['k2']);
  });
});
