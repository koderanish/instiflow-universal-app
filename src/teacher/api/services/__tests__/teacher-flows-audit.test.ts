import type { ApiClient } from '../../client';
import { createAssignmentsService } from '../assignments.service';
import { createClassLogsService } from '../class-logs.service';
import { createSyllabusService } from '../syllabus.service';

function makeMockClient() {
  const calls: Array<{ method: string; path: string }> = [];
  const client = {
    get: jest.fn(async (path: string) => {
      calls.push({ method: 'GET', path });
      return [] as unknown;
    }),
    post: jest.fn(async (path: string) => {
      calls.push({ method: 'POST', path });
      return {} as unknown;
    }),
    put: jest.fn(async (path: string) => {
      calls.push({ method: 'PUT', path });
      return {
        id: 1,
        timetable_slot_id: null,
        log_date: '2026-12-25',
        log_time: null,
        class_name: '10A',
        section: 'A',
        subject: 'Math',
        homework: null,
        unit_title: null,
        chapter_title: null,
        topic: 'Algebra',
        completed_topics: [],
        topic_progress: 100,
        notes: null,
        created_at: '2026-12-25T00:00:00Z',
      } as unknown;
    }),
    patch: jest.fn(async (path: string) => {
      calls.push({ method: 'PATCH', path });
      return {} as unknown;
    }),
    delete: jest.fn(async (path: string) => {
      calls.push({ method: 'DELETE', path });
      return undefined as unknown;
    }),
  };
  return { client: client as unknown as ApiClient, calls };
}

describe('Teacher API Services — Path Parameter Encoding Security (#46)', () => {
  it('encodes traversal/injection characters in assignments service paths', async () => {
    const { client, calls } = makeMockClient();
    const svc = createAssignmentsService(client);
    const maliciousId = '../admin/users?all=1';
    const maliciousStudent = '../../secret#frag';

    await svc.detail(maliciousId);
    await svc.update(maliciousId, { title: 'Test' });
    await svc.remove(maliciousId);
    await svc.submissions(maliciousId);
    await svc.grade(maliciousId, maliciousStudent, { marks: 10 });

    const encId = encodeURIComponent(maliciousId);
    const encStu = encodeURIComponent(maliciousStudent);
    expect(calls).toEqual([
      { method: 'GET', path: `/assignments/${encId}` },
      { method: 'PUT', path: `/assignments/${encId}` },
      { method: 'DELETE', path: `/assignments/${encId}` },
      { method: 'GET', path: `/assignments/${encId}/submissions` },
      { method: 'PUT', path: `/assignments/${encId}/submissions/${encStu}` },
    ]);
  });

  it('encodes subjectId in syllabus curriculum path', async () => {
    const { client, calls } = makeMockClient();
    const svc = createSyllabusService(client);

    await svc.curriculum('../123' as unknown as number);
    expect(calls[0]).toEqual({
      method: 'GET',
      path: `/subjects/${encodeURIComponent('../123')}/curriculum`,
    });
  });

  it('encodes log id in class-logs update and remove paths', async () => {
    const { client, calls } = makeMockClient();
    const svc = createClassLogsService(client);
    const maliciousId = '42/../../admin';

    await svc.update(maliciousId, { topic: 'Algebra' });
    await svc.remove(maliciousId);

    const enc = encodeURIComponent(maliciousId);
    expect(calls).toEqual([
      { method: 'PUT', path: `/class-logs/${enc}` },
      { method: 'DELETE', path: `/class-logs/${enc}` },
    ]);
  });
});
