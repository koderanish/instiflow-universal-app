import {
  busCounts,
  defaultDirection,
  groupByStop,
  normalizeMarkStatus,
  searchStudents,
  serverMark,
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
});
