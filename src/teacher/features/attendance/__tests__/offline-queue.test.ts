import * as SecureStore from 'expo-secure-store';

import {
  attendanceQueueKey,
  useAttendanceQueueStore,
  type EnqueueAttendanceInput,
} from '../offline-queue';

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
    useAttendanceQueueStore.setState({ items: [], syncing: false, hydrated: false });
    jest.clearAllMocks();
  });

  it('enqueues, deduplicates by class/section/date, and restores on hydrate', async () => {
    const first = await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    expect(first.key).toBe(attendanceQueueKey(12, 3, '2026-12-25'));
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
    useAttendanceQueueStore.setState({ items: [], hydrated: false });
    await useAttendanceQueueStore.getState().hydrate();
    expect(useAttendanceQueueStore.getState().hydrated).toBe(true);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
    expect(SecureStore.getItemAsync).toHaveBeenCalled();
  });

  it('flushes queued batches on reconnect and removes synced items', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const submit = jest.fn().mockResolvedValue({ success: true });

    const result = await useAttendanceQueueStore.getState().flush(submit);
    expect(submit).toHaveBeenCalledTimes(1);
    expect(result.synced).toBe(1);
    expect(result.failed).toBe(0);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
  });

  it('keeps items queued when flush fails with a network connectivity error', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const networkErr = Object.assign(new Error('Network offline'), { isNetworkError: true });
    const submit = jest.fn().mockRejectedValue(networkErr);

    const result = await useAttendanceQueueStore.getState().flush(submit);
    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(1);
  });

  it('drops permanently rejected batches (4xx) so they do not block future syncs', async () => {
    await useAttendanceQueueStore.getState().enqueue(sampleBatch());
    const submit = jest.fn().mockRejectedValue(new Error('Forbidden'));

    const result = await useAttendanceQueueStore.getState().flush(submit);
    expect(result.synced).toBe(0);
    expect(result.failed).toBe(1);
    expect(useAttendanceQueueStore.getState().items).toHaveLength(0);
  });
});
