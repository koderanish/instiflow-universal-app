import {
  buildStatusBody,
  canComplete,
  dutyActions,
  normalizeDutyStatus,
  parseSupportDuties,
  splitDuties,
} from '../support-duties';
import { dutyItemsForIdentity, dutyQueueKey, mergeQueuedUpdate, type QueuedDutyUpdate } from '../support-queue';

describe('parseSupportDuties', () => {
  it('reads the duty shapes the backend sends, by name', () => {
    const duties = parseSupportDuties([
      {
        id: 11,
        title: 'Clean Class 5 corridor',
        location: 'Class 5 corridor',
        task_date: '2026-12-29',
        duty_date: '2026-12-29',
        start_time: '07:30:00',
        instructions: 'Mop and empty both dustbins.',
        priority: 'urgent',
        status: 'PENDING',
        photo_required: true,
      },
      {
        duty_id: '12',
        duty_label: 'Water the garden plants',
        place: 'Front garden',
        date: '2026-12-29T00:00:00.000Z',
        status: 'started',
        requires_photo: 'yes',
      },
      { title: 'No id, cannot act' },
      { id: 11, title: 'Duplicate row' },
    ]);
    expect(duties).toHaveLength(2);
    expect(duties[0]).toMatchObject({
      id: '11',
      title: 'Clean Class 5 corridor',
      date: '2026-12-29',
      startTime: '07:30',
      priority: 'urgent',
      status: 'assigned',
      photoRequired: true,
    });
    expect(duties[1]).toMatchObject({ status: 'in_progress', photoRequired: true, date: '2026-12-29' });
  });

  it('folds status spellings and never invents a done state', () => {
    expect(normalizeDutyStatus('done')).toBe('completed');
    expect(normalizeDutyStatus('on hold')).toBe('blocked');
    expect(normalizeDutyStatus('accepted')).toBe('in_progress');
    expect(normalizeDutyStatus('something-new')).toBe('assigned');
    expect(normalizeDutyStatus(null)).toBe('assigned');
  });
});

describe('splitDuties', () => {
  it('today first, past work in history, future work upcoming', () => {
    const duties = parseSupportDuties([
      { id: 1, title: 'Fill drinking water', duty_date: '2026-12-29', status: 'assigned' },
      { id: 2, title: 'Clean washrooms', duty_date: '2026-12-28', status: 'completed' },
      { id: 3, title: 'Garden cleaning', duty_date: '2026-12-30', status: 'assigned' },
      { id: 4, title: 'Help in office', status: 'blocked' },
    ]);
    const split = splitDuties(duties, '2026-12-29');
    // Undated open work is never hidden; blocked reads before to-do.
    expect(split.today.map((d) => d.id)).toEqual(['4', '1']);
    expect(split.history.map((d) => d.id)).toEqual(['2']);
    expect(split.upcoming.map((d) => d.id)).toEqual(['3']);
  });
});

describe('duty actions and photo gate', () => {
  const base = parseSupportDuties([
    { id: 5, title: 'Clean the hall', duty_date: '2026-12-29', status: 'in_progress', photo_required: true },
  ])[0]!;

  it('only open duties show actions', () => {
    expect(dutyActions('assigned')).toEqual(['start', 'blocked']);
    expect(dutyActions('in_progress')).toEqual(['complete', 'blocked']);
    expect(dutyActions('blocked')).toEqual(['start']);
    expect(dutyActions('completed')).toEqual([]);
    expect(dutyActions('cancelled')).toEqual([]);
  });

  it('photo-required duty cannot finish without a photo', () => {
    expect(canComplete(base, false)).toBe(false);
    expect(canComplete(base, true)).toBe(true);
    expect(canComplete({ ...base, photoUrl: 'https://school.example/proof.jpg' }, false)).toBe(true);
    expect(canComplete({ ...base, photoRequired: false }, false)).toBe(true);
    expect(canComplete({ ...base, status: 'assigned' }, true)).toBe(false);
  });

  it('status body is the exact backend contract', () => {
    expect(
      buildStatusBody({ action: 'blocked', reason: 'Water tap is broken', clientMutationId: 'c1' }),
    ).toEqual({
      status: 'BLOCKED',
      client_mutation_id: 'c1',
      reason: 'Water tap is broken',
    });
    expect(buildStatusBody({ action: 'start', clientMutationId: 'c0' })).toEqual({
      status: 'IN_PROGRESS',
      client_mutation_id: 'c0',
    });
    expect(
      buildStatusBody({ action: 'complete', photoBase64: 'abc', clientMutationId: 'c2' }),
    ).toEqual({
      status: 'COMPLETED',
      client_mutation_id: 'c2',
      photo_base64: 'abc',
      photo_mime: 'image/jpeg',
    });
  });
});

describe('offline queue rules', () => {
  const item = (action: QueuedDutyUpdate['action'], recordedAt: string): QueuedDutyUpdate => ({
    key: dutyQueueKey({ userId: '7', schoolId: '3', dutyId: '11', action }),
    clientId: `7-11-${action}-${recordedAt}`,
    userId: '7',
    schoolId: '3',
    dutyId: '11',
    dutyTitle: 'Clean Class 5 corridor',
    action,
    status: action === 'start' ? 'in_progress' : action === 'complete' ? 'completed' : 'blocked',
    note: null,
    recordedAt,
    queuedAt: recordedAt,
    attempts: 0,
    lastError: null,
  });

  it('duplicate tap queues once; start then done keeps order', () => {
    let items = mergeQueuedUpdate([], item('start', '2026-12-29T07:00:00.000Z'));
    items = mergeQueuedUpdate(items, item('start', '2026-12-29T07:01:00.000Z'));
    expect(items).toHaveLength(1);
    items = mergeQueuedUpdate(items, item('complete', '2026-12-29T07:20:00.000Z'));
    expect(items.map((entry) => entry.action)).toEqual(['start', 'complete']);
  });

  it('only the signed-in person and school can sync', () => {
    const mine = item('start', '2026-12-29T07:00:00.000Z');
    const other = { ...mine, key: 'other', userId: '8' };
    expect(dutyItemsForIdentity([mine, other], { userId: '7', schoolId: '3' })).toEqual([mine]);
    expect(dutyItemsForIdentity([mine], { userId: '7', schoolId: '9' })).toEqual([]);
  });
});
