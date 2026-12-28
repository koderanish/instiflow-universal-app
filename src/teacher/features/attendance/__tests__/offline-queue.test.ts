import * as SecureStore from 'expo-secure-store';

import {
  attendanceQueueKey,
  queueOwnerOf,
  useAttendanceQueueStore,
  type EnqueueAttendanceInput,
} from '../offline-queue';

const meera = { userId: 7, institutionId: 1 };
const ravi = { userId: 8, institutionId: 1 };
const otherSchool = { userId: 7, institutionId: 2 };

const mockStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
  getItemAsync: jest.fn((key: string) => Promise.resolve(mockStore.get(key) ?? null)),
  setItemAsync: jest.fn((key: string, value: string) => {
    mockStore.set(key, value);
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    mockStore.delete(key);
    return Promise.resolve();
  }),
}));

const sampleBatch = (overrides: Partial<EnqueueAttendanceInput> = {}): EnqueueAttendanceInput => ({
  owner: meera,
  classId: 12,
  sectionId: 3,
  classLabel: 'Class 5-A',
  iso: '2026-12-25',
  records: [
    { student_id: 101, class_id: 12, attendance_date: '2026-12-25', status: 'present' },
    { student_id: 102, class_id: 12, attendance_date: '2026-12-25', status: 'absent' },
  ],
  ...overrides,
});

describe('offline attendance queue', () => {
  beforeEach(() => {
    mockStore.clear();
    useAttendanceQueueStore.setState({ items: [], owner: null, syncing: false, hydrated: false });
    jest.clearAllMocks();
  });

  it('enqueues, deduplicates by class/section/date, and restores on hydrate', async () => {
    const first = await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    expect(first.key).toBe(attendanceQueueKey(meera, 12, 3, '2026-12-25'));
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);

    // Re-enqueuing same class/section/date replaces rather than duplicating.
    await useAttendanceQueueStore.getState().enqueue(
      sampleBatch({
        records: [{ student_id: 101, class_id: 12, attendance_date: '2026-12-25', status: 'late' }],
      }),
    );
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(useAttendanceQueueStore.getState().items[0]?.records[0]?.status).toBe('late');

    // Simulate app restart and hydrate from SecureStore.
    useAttendanceQueueStore.setState({ items: [], owner: null, hydrated: false });
    await useAttendanceQueueStore.getState().hydrate(meera);
    expect(useAttendanceQueueStore.getState().hydrated).toBe(true);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(SecureStore.getItemAsync).toHaveBeenCalled();
  });

  it('flushes queued batches on reconnect and removes synced items', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const submit = jest.fn().mockResolvedValue({ success: true });

    const result = await useAttendanceQueueStore.getState().flush(meera, submit);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(result.synced).toBe(1);
    expect(result.failed).toBe(0);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
  });

  it('keeps items queued when flush fails with a network connectivity error', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const networkErr = Object.assign(new Error('Network offline'), { isNetworkError: true });
    const submit = jest.fn().mockRejectedValue(networkErr);

    const result = await useAttendanceQueueStore.getState().flush(meera, submit);
    expect(result.synced).toBe(0);
    expect(result.failed).toBe(0);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(useAttendanceQueueStore.getState().items[0]?.status).toBe('pending');
  });

  it('keeps server-rejected batches as failed instead of silently dropping marks', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const submit = jest.fn().mockRejectedValue(new Error('Forbidden'));

    const result = await useAttendanceQueueStore.getState().flush(meera, submit);
    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(useAttendanceQueueStore.getState().items[0]?.status).toBe('failed');

    // Auto-sync does not retry failed items; a manual retry does.
    const retry = jest.fn().mockResolvedValue({ success: true });
    await useAttendanceQueueStore.getState().flush(meera, retry);
    expect(retry).not.toHaveBeenCalled();
    const retried = await useAttendanceQueueStore
      .getState()
      .flush(meera, retry, { retryFailed: true });
    expect(retried.synced).toBe(1);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
  });

  it('never syncs or shows another login’s queued marks on a shared phone', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());

    // Ravi signs in on the same phone: Meera’s marks are invisible to him
    // and his reconnect sync must not submit them under his login.
    await useAttendanceQueueStore.getState().hydrate(ravi);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
    const submit = jest.fn().mockResolvedValue({ success: true });
    const result = await useAttendanceQueueStore.getState().flush(ravi, submit);
    expect(submit).not.toHaveBeenCalled();
    expect(result.synced).toBe(0);

    // Same user, different school: also not hers to sync there.
    await useAttendanceQueueStore.getState().hydrate(otherSchool);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);

    // Meera signs back in: her marks are still waiting and sync as her.
    await useAttendanceQueueStore.getState().hydrate(meera);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    const mine = await useAttendanceQueueStore.getState().flush(meera, submit);
    expect(mine.synced).toBe(1);
  });

  it('stops mid-flush on logout/login switch instead of syncing under the new login', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    await useAttendanceQueueStore
      .getState()
      .enqueue(sampleBatch({ iso: '2026-12-26' }));

    // First item syncs, then the session switches to Ravi before the second.
    const submit = jest.fn().mockImplementation(async () => {
      useAttendanceQueueStore.getState().resetSession();
      await useAttendanceQueueStore.getState().hydrate(ravi);
      return { success: true };
    });
    const result = await useAttendanceQueueStore.getState().flush(meera, submit);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(result.synced).toBe(1);
    // Ravi sees nothing; Meera's remaining item is still stored for her.
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
    await useAttendanceQueueStore.getState().hydrate(meera);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(useAttendanceQueueStore.getState().items[0]?.iso).toBe('2026-12-26');
    expect(useAttendanceQueueStore.getState().items[0]?.status).toBe('pending');
  });

  it('removes legacy unbound items instead of syncing them under the next login', async () => {
    mockStore.set('instiflow_att_q_index', JSON.stringify(['12_3_2026-12-25']));
    mockStore.set(
      'instiflow_att_q_12_3_2026-12-25',
      JSON.stringify({
        key: '12_3_2026-12-25',
        classId: 12,
        sectionId: 3,
        classLabel: 'Class 5-A',
        iso: '2026-12-25',
        records: [{ student_id: 101, class_id: 12, attendance_date: '2026-12-25', status: 'present' }],
        queuedAt: '2026-12-25T00:00:00.000Z',
      }),
    );
    await useAttendanceQueueStore.getState().hydrate(meera);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
    expect(mockStore.has('instiflow_att_q_12_3_2026-12-25')).toBe(false);
  });

  it('derives the queue owner only from a real user and school', () => {
    expect(queueOwnerOf({ id: 7, institution_id: 1 })).toEqual(meera);
    expect(queueOwnerOf({ id: '7', institution_id: '1' })).toEqual(meera);
    expect(queueOwnerOf({ id: 7, institution_id: null })).toBeNull();
    expect(queueOwnerOf(null)).toBeNull();
  });
});
