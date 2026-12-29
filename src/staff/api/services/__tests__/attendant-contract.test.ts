import { createRoleDashboardsService } from '../role-dashboards.service';
import type { ApiClient } from '../../client';

function fakeClient(responses: Record<string, unknown>) {
  const calls: { method: string; path: string; arg?: unknown }[] = [];
  const client = {
    get: async (path: string, query?: unknown) => {
      calls.push({ method: 'get', path, arg: query });
      return responses[path];
    },
    post: async (path: string, body?: unknown) => {
      calls.push({ method: 'post', path, arg: body });
      return responses[path];
    },
  } as unknown as ApiClient;
  return { client, calls };
}

describe('attendant backend contract', () => {
  it('fetches students by direction and date with counts and stop groups', async () => {
    const { client, calls } = fakeClient({
      '/transport/attendant/students': {
        success: true,
        data: [{ student_id: 55, full_name: 'Aarav Sharma', status: 'boarded' }],
        counts: {
          total: 1,
          boarded: 1,
          not_boarded: 0,
          absent: 0,
          dropped: 0,
          waiting: 0,
          remaining: 0,
        },
        stops: [
          {
            stop_id: 9,
            stop_name: 'Koilwar',
            stop_order: 1,
            students: [{ student_id: 55, full_name: 'Aarav Sharma', status: 'boarded' }],
          },
        ],
        direction: 'pickup',
        date: '2026-12-29',
      },
    });
    const api = createRoleDashboardsService(client);
    const result = await api.attendantStudents('pickup', '2026-12-29');
    expect(calls[0]).toEqual({
      method: 'get',
      path: '/transport/attendant/students',
      arg: { direction: 'pickup', date: '2026-12-29' },
    });
    expect(result.students).toHaveLength(1);
    expect(result.counts?.boarded).toBe(1);
    expect(result.stops[0]?.stopName).toBe('Koilwar');
    expect(result.direction).toBe('pickup');
  });

  it('reads day_counts and stops from a wrapped data payload', async () => {
    const { client } = fakeClient({
      '/transport/attendant/students': {
        success: true,
        data: {
          students: [
            {
              student_id: 55,
              assignment_id: 900,
              full_name: 'Aarav Sharma',
              drop_status: 'dropped',
              drop_marked_by: 'ramu',
            },
            {
              student_id: 56,
              assignment_id: 901,
              full_name: 'Ananya Verma',
              drop_status: 'not_marked',
            },
          ],
          day_counts: {
            students: 2,
            boarded: 1,
            dropped: 1,
            absent: 0,
            not_boarded: 0,
            not_marked: 1,
          },
          stops: [
            {
              stop_id: 9,
              stop_name: 'Koilwar',
              stop_order: 1,
              students: [{ student_id: 55, full_name: 'Aarav Sharma', drop_status: 'dropped' }],
            },
          ],
          direction: 'drop',
          date: '2026-12-29',
        },
      },
    });
    const api = createRoleDashboardsService(client);
    const result = await api.attendantStudents('drop', '2026-12-29');
    expect(result.students).toHaveLength(2);
    expect(result.counts).toMatchObject({ total: 2, dropped: 1, remaining: 1 });
    expect(result.stops[0]?.students).toHaveLength(1);
    expect(result.direction).toBe('drop');
  });

  it('posts batch sync events and maps accepted, duplicate and rejected', async () => {
    const { client, calls } = fakeClient({
      '/transport/attendant/boarding/sync': {
        success: true,
        data: {
          results: [
            { client_id: 'c1', outcome: 'accepted', code: 201 },
            { client_id: 'c2', outcome: 'duplicate', code: 200 },
            {
              client_id: 'c3',
              outcome: 'rejected',
              code: 404,
              error: 'Student is not on this bus route',
            },
          ],
          accepted: 1,
          duplicates: 1,
          rejected: 1,
        },
      },
    });
    const api = createRoleDashboardsService(client);
    const base = {
      direction: 'pickup' as const,
      status: 'boarded' as const,
      recordedAt: '2026-12-29T02:00:00.000Z',
    };
    const results = await api.postBoardingSync([
      { ...base, studentId: '55', clientId: 'c1' },
      { ...base, studentId: '56', clientId: 'c2' },
      { ...base, studentId: '57', clientId: 'c3' },
    ]);
    const body = calls[0]?.arg as { events: Record<string, unknown>[] };
    expect(body.events).toHaveLength(3);
    expect(body.events[0]).toMatchObject({
      student_id: '55',
      direction: 'pickup',
      status: 'boarded',
      client_id: 'c1',
      recorded_at: '2026-12-29T02:00:00.000Z',
    });
    expect(results.map((r) => r.outcome)).toEqual(['accepted', 'duplicate', 'rejected']);
    expect(results[2]?.error).toContain('not on this bus');
  });
});
