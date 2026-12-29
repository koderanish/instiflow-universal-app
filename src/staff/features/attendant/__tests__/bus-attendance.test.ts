import {
  busCounts,
  busMarksFor,
  combineBusStudentRows,
  dedupeBusStudents,
  defaultDirection,
  groupByStop,
  normalizeMarkStatus,
  searchStudents,
  serverMark,
  studentNameOf,
  type BusMark,
} from '../bus-attendance';

const mark = (status: BusMark['status']): BusMark => ({
  status,
  recordedAt: null,
  markedByName: null,
  pending: false,
  failed: false,
});

describe('bus attendance model', () => {
  it('normalizes server statuses and keeps directions apart', () => {
    expect(normalizeMarkStatus('Picked Up')).toBe('boarded');
    expect(normalizeMarkStatus('dropped-off')).toBe('dropped');
    expect(normalizeMarkStatus('not boarded')).toBe('not_boarded');
    expect(normalizeMarkStatus('absent')).toBe('absent');
    expect(normalizeMarkStatus('present')).toBeNull();
    const row = {
      student_id: '1',
      pickup_status: 'boarded',
      drop_status: 'not_marked',
    };
    expect(serverMark(row, 'pickup')?.status).toBe('boarded');
    expect(serverMark(row, 'drop')).toBeNull();
    // A lone morning status must not read as dropped in the afternoon.
    expect(serverMark({ student_id: '1', status: 'boarded' }, 'drop')).toBeNull();
    expect(serverMark({ student_id: '1', status: 'absent' }, 'drop')?.status).toBe('absent');
    // Backend drop_status is dropped|not_marked; raw absent/not_boarded wins.
    expect(
      serverMark({ student_id: '1', drop_status: 'not_marked', drop_status_raw: 'absent' }, 'drop')
        ?.status,
    ).toBe('absent');
    expect(
      serverMark({ student_id: '1', status: 'waiting', pickup_status: 'not_marked' }, 'pickup'),
    ).toBeNull();
  });

  it('opens Pickup in the morning and Drop in the afternoon unless the trip says otherwise', () => {
    expect(defaultDirection(null, new Date(2026, 11, 29, 7, 30))).toBe('pickup');
    expect(defaultDirection(null, new Date(2026, 11, 29, 15, 30))).toBe('drop');
    expect(defaultDirection({ trip_type: 'drop' }, new Date(2026, 11, 29, 7, 30))).toBe('drop');
    expect(defaultDirection({ direction: 'morning' }, new Date(2026, 11, 29, 15, 30))).toBe(
      'pickup',
    );
  });

  it('counts total, done, absent, not-boarded and remaining per direction', () => {
    const students = [
      { student_id: '1' },
      { student_id: '2' },
      { student_id: '3' },
      { student_id: '4' },
    ];
    const marks = new Map<string, BusMark>([
      ['1', mark('boarded')],
      ['2', mark('absent')],
      ['3', mark('not_boarded')],
    ]);
    expect(busCounts(students, marks, 'pickup')).toEqual({
      total: 4,
      done: 1,
      absent: 1,
      notBoarded: 1,
      remaining: 1,
    });
  });

  it('groups stop-wise in route order and searches by name, class and stop', () => {
    const students = [
      {
        student_id: '1',
        full_name: 'Aarav Sharma',
        class_name: 'Class 5',
        pickup_stop: 'Koilwar',
        stop_sequence: 2,
      },
      {
        student_id: '2',
        full_name: 'Ananya Verma',
        class_name: 'Class 8',
        pickup_stop: 'Bahiyara',
        stop_sequence: 1,
      },
      {
        student_id: '3',
        full_name: 'Arjun Verma',
        class_name: 'Class 5',
        pickup_stop: 'Koilwar',
        stop_sequence: 2,
      },
    ];
    const groups = groupByStop(students, 'pickup');
    expect(groups.map((g) => g.stop)).toEqual(['Bahiyara', 'Koilwar']);
    expect(groups[1]?.students).toHaveLength(2);
    expect(searchStudents(students, 'ananya')).toHaveLength(1);
    expect(searchStudents(students, 'koilwar')).toHaveLength(2);
    expect(searchStudents(students, 'class 5')).toHaveLength(2);
  });

  it('dedupes Aarav/Ananya sent flat, under stops and as duplicate assignments', () => {
    // Screenshot shape: two students, each duplicated, counts that
    // contradicted the rows (Students 2, Dropped 1, Not marked 2).
    const aarav = {
      student_id: 55,
      assignment_id: 900,
      route_id: 7,
      full_name: 'Aarav Sharma',
      class_name: 'Class 5',
      pickup_stop_name: 'Koilwar',
      drop_stop_name: 'Koilwar',
      pickup_status: 'boarded',
      pickup_time: '2026-12-29T02:00:00.000Z',
      pickup_marked_by: 'ramu',
      drop_status: 'dropped',
      drop_time: '2026-12-29T09:00:00.000Z',
      drop_marked_by: 'ramu',
    };
    const ananya = {
      student_id: 56,
      assignment_id: 901,
      route_id: 7,
      full_name: 'Ananya Verma',
      class_name: 'Class 8',
      pickup_stop_name: 'Bahiyara',
      drop_stop_name: 'Bahiyara',
      pickup_status: 'not_marked',
      drop_status: 'not_marked',
    };
    const flat = [aarav, ananya, { ...aarav, assignment_id: 902 }, { ...ananya }];
    const stops = [
      { stopId: '9', stopName: 'Koilwar', stopOrder: 2, students: [{ ...aarav }] },
      { stopId: '8', stopName: 'Bahiyara', stopOrder: 1, students: [{ ...ananya }, { ...ananya }] },
    ];

    const pickupRows = combineBusStudentRows(flat, stops, 'pickup');
    expect(pickupRows.map((row) => studentNameOf(row))).toEqual(['Aarav Sharma', 'Ananya Verma']);
    const groups = groupByStop(pickupRows, 'pickup');
    expect(groups.map((g) => [g.stop, g.students.length])).toEqual([
      ['Bahiyara', 1],
      ['Koilwar', 1],
    ]);
    expect(searchStudents(flat, 'aarav')).toHaveLength(1);

    // Direction counts over the deduped rows always add up.
    expect(busCounts(pickupRows, busMarksFor(pickupRows, 'pickup'), 'pickup')).toEqual({
      total: 2,
      done: 1,
      absent: 0,
      notBoarded: 0,
      remaining: 1,
    });
    const dropRows = combineBusStudentRows(flat, stops, 'drop');
    expect(busCounts(dropRows, busMarksFor(dropRows, 'drop'), 'drop')).toEqual({
      total: 2,
      done: 1,
      absent: 0,
      notBoarded: 0,
      remaining: 1,
    });
    // Even raw duplicated rows count once.
    expect(busCounts(flat, busMarksFor(flat, 'drop'), 'drop').total).toBe(2);
  });

  it('merges status, time and marked-by from duplicate copies', () => {
    const rows = dedupeBusStudents([
      {
        student_id: '55',
        route_id: '7',
        full_name: 'Aarav Sharma',
        pickup_status: 'not_marked',
        drop_status: 'not_marked',
      },
      {
        student_id: '55',
        route_id: '7',
        assignment_id: '900',
        pickup_status: 'boarded',
        pickup_time: '2026-12-29T02:00:00.000Z',
        pickup_marked_by: 'ramu',
        drop_status_raw: 'absent',
        drop_marked_by: 'ramu',
      },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.assignment_id).toBe('900');
    expect(serverMark(rows[0]!, 'pickup')).toMatchObject({
      status: 'boarded',
      recordedAt: '2026-12-29T02:00:00.000Z',
      markedByName: 'ramu',
    });
    expect(serverMark(rows[0]!, 'drop')).toMatchObject({
      status: 'absent',
      markedByName: 'ramu',
    });
    // Same student on another route is a separate row.
    expect(
      dedupeBusStudents([
        { student_id: '55', route_id: '7', full_name: 'Aarav Sharma' },
        { student_id: '55', route_id: '8', full_name: 'Aarav Sharma' },
      ]),
    ).toHaveLength(2);
  });

  it('applies an offline queue mark once to the deduped row', () => {
    const duplicated = [
      { student_id: '55', route_id: '7', full_name: 'Aarav Sharma', pickup_status: 'boarded' },
      { student_id: '55', route_id: '7', full_name: 'Aarav Sharma', pickup_status: 'boarded' },
      { student_id: '56', route_id: '7', full_name: 'Ananya Verma', pickup_status: 'not_marked' },
      { student_id: '56', route_id: '7', full_name: 'Ananya Verma', pickup_status: 'not_marked' },
    ];
    const marks = busMarksFor(duplicated, 'pickup', [
      {
        studentId: '56',
        status: 'boarded',
        recordedAt: '2026-12-29T02:05:00.000Z',
        markedByName: 'ramu',
        lastError: null,
      },
    ]);
    expect(marks.get('56')).toMatchObject({ status: 'boarded', pending: true });
    expect(busCounts(duplicated, marks, 'pickup')).toEqual({
      total: 2,
      done: 2,
      absent: 0,
      notBoarded: 0,
      remaining: 0,
    });
    // Undoing a waiting mark removes it from the single row.
    const undone = busMarksFor(duplicated, 'pickup', [
      {
        studentId: '55',
        status: 'not_marked',
        recordedAt: '2026-12-29T02:06:00.000Z',
        markedByName: 'ramu',
      },
    ]);
    expect(undone.has('55')).toBe(false);
  });

  it('keeps pickup and drop remaining apart, absent remaining in neither', () => {
    const rows = [
      { student_id: '55', full_name: 'Aarav Sharma', pickup_status: 'boarded' },
      { student_id: '56', full_name: 'Ananya Verma', pickup_status: 'absent' },
    ];
    // Morning done, afternoon still to drop Aarav; Ananya absent all day.
    expect(busCounts(rows, busMarksFor(rows, 'pickup'), 'pickup')).toEqual({
      total: 2,
      done: 1,
      absent: 1,
      notBoarded: 0,
      remaining: 0,
    });
    expect(busCounts(rows, busMarksFor(rows, 'drop'), 'drop')).toEqual({
      total: 2,
      done: 0,
      absent: 1,
      notBoarded: 0,
      remaining: 1,
    });
  });
});
