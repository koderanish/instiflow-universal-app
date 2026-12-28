import { pickText, type Row } from '@staff/api/services/role-dashboards.service';

/**
 * Bus attendance model: the attendant's core job.
 *
 * Two directions, kept apart everywhere (UI, queue, API payload) so the
 * Admin Panel today view can show pickup and drop separately:
 * - pickup (morning): boarded / not_boarded / absent
 * - drop (afternoon): dropped / not_boarded / absent
 * `not_marked` is never sent: the backend has no undo status, a synced
 * mark is corrected to another status instead.
 * This is student bus attendance — not classroom attendance and not the
 * attendant's own staff QR attendance.
 */

export type BusDirection = 'pickup' | 'drop';

export type BusMarkStatus = 'boarded' | 'dropped' | 'not_boarded' | 'absent' | 'not_marked';

export interface BusMark {
  status: Exclude<BusMarkStatus, 'not_marked'>;
  recordedAt: string | null;
  markedByName: string | null;
  pending: boolean;
  failed: boolean;
}

export function normalizeMarkStatus(value: unknown): BusMarkStatus | null {
  if (typeof value !== 'string') return null;
  const code = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  switch (code) {
    case 'boarded':
    case 'picked_up':
    case 'pickup_done':
    case 'on_bus':
      return 'boarded';
    case 'dropped':
    case 'dropped_off':
    case 'drop_done':
    case 'got_down':
      return 'dropped';
    case 'not_boarded':
    case 'not_on_bus':
    case 'missed':
    case 'no_show':
      return 'not_boarded';
    case 'absent':
    case 'leave':
    case 'on_leave':
      return 'absent';
    case 'not_marked':
    case 'pending':
    case 'waiting':
    case '':
      return 'not_marked';
    default:
      return null;
  }
}

/** A status only counts in its own direction; absent/not-boarded count in both. */
export function statusForDirection(
  status: BusMarkStatus | null,
  direction: BusDirection,
): BusMark['status'] | null {
  if (!status || status === 'not_marked') return null;
  if (direction === 'pickup' && status === 'dropped') return null;
  if (direction === 'drop' && status === 'boarded') return null;
  return status;
}

export function directionForStatus(status: BusMarkStatus): BusDirection {
  return status === 'dropped' ? 'drop' : 'pickup';
}

/**
 * Which list to open first: the trip's own direction when the backend
 * sends one, otherwise morning = Pickup, afternoon = Drop.
 */
export function defaultDirection(bus: Row | null | undefined, now: Date): BusDirection {
  const raw = (
    pickText(bus, ['direction', 'trip_direction', 'trip_type', 'run_type', 'period', 'shift']) ?? ''
  )
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (['drop', 'dropoff', 'drop_off', 'afternoon', 'evening', 'return', 'down'].includes(raw)) {
    return 'drop';
  }
  if (['pickup', 'pick_up', 'morning', 'up'].includes(raw)) return 'pickup';
  return now.getHours() < 12 ? 'pickup' : 'drop';
}

export function studentIdOf(row: Row): string | null {
  return pickText(row, ['student_id', 'id']);
}

export function studentNameOf(row: Row): string {
  return pickText(row, ['full_name', 'student_name', 'name']) ?? 'Student';
}

export function stopNameOf(row: Row, direction: BusDirection): string {
  return (
    pickText(
      row,
      direction === 'pickup'
        ? ['pickup_stop_name', 'pickup_stop', 'stop_name', 'stop', 'drop_stop_name', 'drop_stop']
        : ['drop_stop_name', 'drop_stop', 'stop_name', 'stop', 'pickup_stop_name', 'pickup_stop'],
    ) ?? 'Bus stop'
  );
}

export function stopIdOf(row: Row, direction: BusDirection): string | null {
  return pickText(
    row,
    direction === 'pickup'
      ? ['pickup_stop_id', 'stop_id', 'drop_stop_id']
      : ['drop_stop_id', 'stop_id', 'pickup_stop_id'],
  );
}

/** The server's mark for one student in one direction, if it sent one. */
export function serverMark(row: Row, direction: BusDirection): BusMark | null {
  const specific =
    direction === 'pickup'
      ? pickText(row, ['pickup_status', 'boarding_status', 'boarded_status'])
      : // Backend drop_status is dropped|not_marked only; the raw mark
        // (absent / not_boarded) lives in drop_status_raw.
        pickText(row, ['drop_status_raw', 'drop_status', 'dropoff_status', 'drop_off_status']);
  const status = statusForDirection(
    normalizeMarkStatus(specific ?? pickText(row, ['status', 'attendance_status'])),
    direction,
  );
  if (!status) return null;
  return {
    status,
    recordedAt: pickText(
      row,
      direction === 'pickup'
        ? ['pickup_time', 'picked_up_at', 'pickup_at', 'boarded_at', 'marked_at', 'recorded_at']
        : ['drop_time', 'dropped_off_at', 'drop_at', 'dropped_at', 'marked_at', 'recorded_at'],
    ),
    markedByName: pickText(row, ['marked_by_name', 'marked_by', 'attendant_name']),
    pending: false,
    failed: false,
  };
}

export interface BusCounts {
  total: number;
  done: number;
  absent: number;
  notBoarded: number;
  remaining: number;
}

/** Big counts for the bus door: total, boarded/dropped, still remaining. */
export function busCounts(
  students: readonly Row[],
  marks: ReadonlyMap<string, BusMark>,
  direction: BusDirection,
): BusCounts {
  let done = 0;
  let absent = 0;
  let notBoarded = 0;
  for (const row of students) {
    const id = studentIdOf(row);
    const mark = id ? marks.get(id) : undefined;
    if (!mark) continue;
    if (mark.status === 'absent') absent += 1;
    else if (mark.status === 'not_boarded') notBoarded += 1;
    else if (statusForDirection(mark.status, direction) === mark.status) done += 1;
  }
  const total = students.length;
  return {
    total,
    done,
    absent,
    notBoarded,
    remaining: Math.max(total - done - absent - notBoarded, 0),
  };
}

export interface StopGroup {
  stop: string;
  students: Row[];
}

/** Stop-wise grouping in route order (stop sequence when sent, else first seen). */
export function groupByStop(students: readonly Row[], direction: BusDirection): StopGroup[] {
  const groups = new Map<string, { stop: string; seq: number; students: Row[] }>();
  students.forEach((row, index) => {
    const stop = stopNameOf(row, direction);
    const seqRaw = pickText(
      row,
      direction === 'pickup'
        ? ['pickup_stop_sequence', 'stop_sequence', 'sequence', 'stop_order']
        : ['drop_stop_sequence', 'stop_sequence', 'sequence', 'stop_order'],
    );
    const seq = seqRaw !== null && Number.isFinite(Number(seqRaw)) ? Number(seqRaw) : index;
    const group = groups.get(stop) ?? { stop, seq, students: [] };
    group.seq = Math.min(group.seq, seq);
    group.students.push(row);
    groups.set(stop, group);
  });
  return [...groups.values()]
    .sort((a, b) => a.seq - b.seq)
    .map(({ stop, students: rows }) => ({ stop, students: rows }));
}

export function searchStudents(students: readonly Row[], query: string): Row[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...students];
  return students.filter((row) =>
    [
      studentNameOf(row),
      pickText(row, ['class_name', 'class']),
      pickText(row, ['section_name', 'section']),
      pickText(row, ['admission_no', 'admission_number', 'roll_no', 'roll_number']),
      stopNameOf(row, 'pickup'),
      stopNameOf(row, 'drop'),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(needle),
  );
}

export function markLabel(status: BusMark['status'], direction: BusDirection): string {
  switch (status) {
    case 'boarded':
      return 'Boarded';
    case 'dropped':
      return 'Dropped';
    case 'not_boarded':
      return direction === 'drop' ? 'Not on bus' : 'Not boarded';
    case 'absent':
      return 'Absent';
  }
}
