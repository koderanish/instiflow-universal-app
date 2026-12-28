import { ApiError, type ApiClient } from '../../client';
import { toNoticeBody } from '@teacher/features/communication/compose';
import { createAssignmentsService } from '../assignments.service';
import { createClassesService } from '../classes.service';
import { createClassLogsService } from '../class-logs.service';
import { createExamsService } from '../exams.service';
import { createNoticesService } from '../notices.service';
import { createResultsService } from '../results.service';
import { createStudentsService } from '../students.service';
import { createSyllabusService } from '../syllabus.service';
import { createTimetableService } from '../timetable.service';

type Fake = {
  client: ApiClient;
  get: jest.Mock;
  post: jest.Mock;
  put: jest.Mock;
  patch: jest.Mock;
  del: jest.Mock;
};

/** A client whose verbs resolve with `response`; lets each test assert the exact wire call. */
function fakeClient(response: unknown = []): Fake {
  const get = jest.fn().mockResolvedValue(response);
  const post = jest.fn().mockResolvedValue(response);
  const put = jest.fn().mockResolvedValue(response);
  const del = jest.fn().mockResolvedValue(undefined);
  const patch = jest.fn().mockResolvedValue(response);
  const client = { get, post, put, patch, delete: del } as unknown as ApiClient;
  return { client, get, post, put, patch, del };
}

describe('students service', () => {
  it('lists with class_id and search only when given', async () => {
    const { client, get } = fakeClient();
    const service = createStudentsService(client);
    await service.list();
    await service.list({ classId: 0, search: 'ana' });
    expect(get).toHaveBeenNthCalledWith(1, '/students', {});
    expect(get).toHaveBeenNthCalledWith(2, '/students', { class_id: '0', search: 'ana' });
  });

  it('reads one student by id', async () => {
    const { client, get } = fakeClient({ id: 7 });
    await expect(createStudentsService(client).detail(7)).resolves.toEqual({ id: 7 });
    expect(get).toHaveBeenCalledWith('/students/7');
  });
});

describe('classes service', () => {
  it('lists and reads classes', async () => {
    const { client, get } = fakeClient();
    const service = createClassesService(client);
    await service.list();
    await service.detail(3);
    expect(get).toHaveBeenNthCalledWith(1, '/teachers/me/classes');
    expect(get).toHaveBeenNthCalledWith(2, '/classes/3');
  });

  it('never falls back to the institution list, even on 404', async () => {
    const { client, get } = fakeClient();
    const error = new ApiError(404, 'Not found');
    get.mockRejectedValueOnce(error);
    await expect(createClassesService(client).list()).rejects.toBe(error);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/teachers/me/classes');
  });

  it('never falls back to the whole school on any other error', async () => {
    for (const error of [new ApiError(500, 'Boom'), new ApiError(403, 'No'), new ApiError(401, 'Auth')]) {
      const { client, get } = fakeClient();
      get.mockRejectedValueOnce(error);
      await expect(createClassesService(client).list()).rejects.toBe(error);
      expect(get).toHaveBeenCalledTimes(1);
    }
  });
});

describe('exams service', () => {
  it('passes academicYear through only when set', async () => {
    const { client, get } = fakeClient();
    const service = createExamsService(client);
    await service.list();
    await service.list({ academicYear: '2026-27' });
    expect(get).toHaveBeenNthCalledWith(1, '/exams', undefined);
    expect(get).toHaveBeenNthCalledWith(2, '/exams', { academicYear: '2026-27' });
  });
});

describe('results service', () => {
  it('lists results', async () => {
    const { client, get } = fakeClient();
    await createResultsService(client).list();
    expect(get).toHaveBeenCalledWith('/results', undefined);
  });

  it('fetches the marks sheet for an exam and class', async () => {
    const { client, get } = fakeClient();
    await createResultsService(client).marksSheet({ examId: 4, classId: 9 });
    expect(get).toHaveBeenCalledWith('/results/marks-sheet', { examId: 4, classId: 9 });
  });

  it('posts changed marks and returns the save summary', async () => {
    const summary = { saved: 2, cleared: 0, recalculated: 2 };
    const { client, post } = fakeClient(summary);
    const body = { examId: 4, classId: 9, marks: [] };
    await expect(createResultsService(client).saveMarks(body)).resolves.toEqual(summary);
    expect(post).toHaveBeenCalledWith('/results/marks', body);
  });
});

describe('notices service', () => {
  it('maps filters to snake_case query keys and skips empty ones', async () => {
    const { client, get } = fakeClient();
    const service = createNoticesService(client);
    await service.list({ audienceType: 'parents', priority: 'high', status: '' });
    expect(get).toHaveBeenCalledWith('/notices', { audience_type: 'parents', priority: 'high' });
  });

  it('posts the composed notice body', async () => {
    const { client, post } = fakeClient({ id: 1 });
    const body = toNoticeBody({ title: ' Hi ', content: ' Body ', targetType: 'parents', targetIds: [7] }, new Date('2026-01-02T03:04:05.000Z'));
    await createNoticesService(client).create(body);
    expect(post).toHaveBeenCalledWith('/notices', {
      title: 'Hi',
      content: 'Body',
      target_type: 'parents',
      target_ids: [7],
      audience_type: 'parents',
      status: 'published',
      send_app_notification: true,
      published_at: '2026-01-02T03:04:05.000Z',
    });
  });
});

describe('timetable service', () => {
  it('reads slots and periods from their own endpoints', async () => {
    const { client, get } = fakeClient();
    const service = createTimetableService(client);
    await service.list();
    await service.periods();
    expect(get).toHaveBeenNthCalledWith(1, '/teachers/me/timetable');
    expect(get).toHaveBeenNthCalledWith(2, '/timetable/periods');
  });

  it('never falls back to the whole-school timetable', async () => {
    const { client, get } = fakeClient();
    const error = new ApiError(404, 'Not found');
    get.mockRejectedValueOnce(error);
    await expect(createTimetableService(client).list()).rejects.toBe(error);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe('syllabus service', () => {
  it('sends the backend query names for the filters', async () => {
    const { client, get } = fakeClient();
    await createSyllabusService(client).list({ subject: 'Maths', className: '8', academicYear: '2026-27' });
    expect(get).toHaveBeenCalledWith('/syllabus/curriculum', { subject: 'Maths', class: '8', academic_year: '2026-27' });
    expect(get).toHaveBeenCalledWith('/syllabus', { subject: 'Maths', class: '8', academic_year: '2026-27' });
  });
});

describe('assignments service', () => {
  it('lists with class_id and status when given', async () => {
    const { client, get } = fakeClient();
    const service = createAssignmentsService(client);
    await service.list();
    await service.list({ classId: 5, status: 'active' });
    expect(get).toHaveBeenNthCalledWith(1, '/assignments', {});
    expect(get).toHaveBeenNthCalledWith(2, '/assignments', { class_id: '5', status: 'active' });
  });

  it('uses the right verb and path for each operation', async () => {
    const { client, get, post, put, del } = fakeClient({});
    const service = createAssignmentsService(client);
    await service.detail(2);
    await service.create({ title: 'HW' });
    await service.update(2, { title: 'HW2' });
    await service.remove(2);
    await service.submissions(2);
    await service.grade(2, 8, { marks: 9 });
    expect(get).toHaveBeenNthCalledWith(1, '/assignments/2');
    expect(post).toHaveBeenCalledWith('/assignments', { title: 'HW' });
    expect(put).toHaveBeenNthCalledWith(1, '/assignments/2', { title: 'HW2' });
    expect(del).toHaveBeenCalledWith('/assignments/2');
    expect(get).toHaveBeenNthCalledWith(2, '/assignments/2/submissions');
    expect(put).toHaveBeenNthCalledWith(2, '/assignments/2/submissions/8', { marks: 9 });
  });
});

describe('class-logs service', () => {
  const row = {
    id: 12,
    timetable_slot_id: 7,
    log_date: '2020-03-15',
    log_time: null,
    class_name: '8',
    section: null,
    subject: 'Maths',
    homework: 'Ex 1',
    unit_title: null,
    chapter_title: 'Algebra',
    topic: null,
    completed_topics: null,
    topic_progress: 40,
    notes: null,
    created_at: '2020-03-15T09:00:00Z',
  };

  it('maps nullable rows to empty strings and arrays', async () => {
    const { client } = fakeClient([row]);
    const [entry] = await createClassLogsService(client).list();
    expect(entry).toMatchObject({
      id: '12',
      date: '2020-03-15',
      time: '',
      className: '8',
      section: '',
      subject: 'Maths',
      timetableSlotId: 7,
      homework: 'Ex 1',
      unitTitle: '',
      chapterTitle: 'Algebra',
      topic: '',
      completedTopics: [],
      topicProgress: 40,
      notes: '',
      createdAt: '2020-03-15T09:00:00Z',
    });
  });

  it('treats an empty response as no entries', async () => {
    const { client } = fakeClient(null);
    await expect(createClassLogsService(client).list()).resolves.toEqual([]);
  });

  it('posts snake_case fields with blanks as null and maps the reply', async () => {
    const { client, post } = fakeClient(row);
    const created = await createClassLogsService(client).create({
      date: '2020-03-15',
      time: '',
      className: '8',
      section: '',
      subject: 'Maths',
      timetableSlotId: 7,
      homework: 'Ex 1',
      unitTitle: '',
      chapterTitle: 'Algebra',
      topic: '',
      completedTopics: ['Algebra'],
      topicProgress: 40,
      notes: '',
    });
    expect(post).toHaveBeenCalledWith('/class-logs', {
      log_date: '2020-03-15',
      log_time: null,
      class_name: '8',
      section: null,
      subject: 'Maths',
      timetable_slot_id: 7,
      homework: 'Ex 1',
      unit_title: null,
      chapter_title: 'Algebra',
      topic: null,
      completed_topics: ['Algebra'],
      topic_progress: 40,
      notes: null,
    });
    expect(created.id).toBe('12');
  });

  it('updates topic, homework and notes by id', async () => {
    const { client, put } = fakeClient(row);
    const updated = await createClassLogsService(client).update('12', { topic: 'Fractions', homework: 'Ex 2', notes: 'Good' });
    expect(put).toHaveBeenCalledWith('/class-logs/12', { topic: 'Fractions', homework: 'Ex 2', notes: 'Good' });
    expect(updated.id).toBe('12');
  });

  it('deletes by id', async () => {
    const { client, del } = fakeClient();
    await createClassLogsService(client).remove('12');
    expect(del).toHaveBeenCalledWith('/class-logs/12');
  });
});

describe('syllabus service (curriculum)', () => {
  it('reads units and topics for a subject, tolerating both envelopes', async () => {
    const wire = { units: [{ id: 4, title: 'Unit 1', topics: [{ id: 9, title: 'Fractions', status: 'completed' }, { id: 10, title: 'Decimals' }] }] };
    const { client, get } = fakeClient(wire);
    const units = await createSyllabusService(client).curriculum(12);
    expect(get).toHaveBeenCalledWith('/subjects/12/curriculum');
    expect(units).toEqual([{ id: '4', title: 'Unit 1', topics: [{ id: '9', title: 'Fractions', status: 'completed' }, { id: '10', title: 'Decimals', status: 'not_started' }] }]);
    const bare = await createSyllabusService(fakeClient(wire.units).client).curriculum(12);
    expect(bare).toEqual(units);
    expect(await createSyllabusService(fakeClient(null).client).curriculum(1)).toEqual([]);
  });

  it('marks a topic completed', async () => {
    const { client, patch } = fakeClient({});
    await createSyllabusService(client).completeTopic('9');
    expect(patch).toHaveBeenCalledWith('/subjects/topics/9', { status: 'completed' });
  });
});
