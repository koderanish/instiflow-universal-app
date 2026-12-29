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
 *
 * Defensive dedupe: the backend sends each student in the flat list AND
 * under stops[].students, and legacy duplicate assignment rows can repeat
 * a student again (Aarav/Ananya shown twice, counts contradicting the
 * rows). Every list is deduped by student + route BEFORE grouping or
 * counting, merging pickup/drop status, time and marked-by into one row,
 * so nobody is listed or counted twice and an offline queue mark keyed
 * by student id lands on the single deduped row.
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
  let status = statusForDirection(
    normalizeMarkStatus(specific ?? pickText(row, ['status', 'attendance_status'])),
    direction,
  );
  if (!status && direction === 'drop') {
    // Absent / not boarded in the morning means nothing to drop in the
    // afternoon — never "remaining" for drop when no drop mark was sent.
    const pickup = normalizeMarkStatus(
      pickText(row, ['pickup_status', 'boarding_status', 'boarded_status']),
    );
    if (pickup === 'absent' || pickup === 'not_boarded') status = pickup;
  }
  if (!status) return null;
  return {
    status,
    recordedAt: pickText(
      row,
      direction === 'pickup'
        ? ['pickup_time', 'picked_up_at', 'pickup_at', 'boarded_at', 'marked_at', 'recorded_at']
        : [
            'drop_time',
            'dropped_off_at',
            'drop_at',
            'dropped_at',
            'marked_at',
            'recorded_at',
            'pickup_time',
          ],
    ),
    markedByName: pickText(
      row,
      direction === 'pickup'
        ? [
            'pickup_marked_by_name',
            'pickup_marked_by',
            'marked_by_name',
            'marked_by',
            'attendant_name',
          ]
        : [
            'drop_marked_by_name',
            'drop_marked_by',
            'marked_by_name',
            'marked_by',
            'attendant_name',
            'pickup_marked_by',
          ],
    ),
    pending: false,
    failed: false,
  };
}

const normKey = (value: string | null | undefined): string =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');

/**
 * One row per student + route. Identity: explicit student_id, else
 * admission number, else name + class. The same student on two
 * different routes stays on both routes; a row with no usable identity
 * is never merged into another student.
 */
export function busStudentKey(row: Row): string {
  const route = normKey(pickText(row, ['route_id', 'routeId'])) || 'route';
  const studentId = pickText(row, ['student_id']);
  if (studentId) return `${route}|id:${normKey(studentId)}`;
  const admission = pickText(row, ['admission_no', 'admission_number']);
  if (admission) return `${route}|adm:${normKey(admission)}`;
  const name = studentNameOf(row);
  const classLabel = pickText(row, ['class_name', 'class', 'section_name', 'section']);
  if (name !== 'Student' || classLabel) {
    return `${route}|name:${normKey(name)}|${normKey(classLabel)}`;
  }
  return `${route}|row:${normKey(pickText(row, ['assignment_id', 'id']))}|${normKey(stopNameOf(row, 'pickup'))}`;
}

function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return true;
  // "Not marked" copies must never overwrite a real mark from a duplicate.
  return (
    typeof value === 'string' &&
    ['not_marked', 'waiting', 'pending'].includes(
      value
        .trim()
        .toLowerCase()
        .replace(/[\s-]+/g, '_'),
    )
  );
}

const MARK_RANK: Record<BusMark['status'], number> = {
  boarded: 3,
  dropped: 3,
  absent: 2,
  not_boarded: 2,
  // not_marked is represented by a null server mark (rank 0).
};

/** The winning mark of two duplicate rows in one direction: a real mark
 * beats not-marked, and between two real marks the later one wins. */
function winningMark(kept: Row, dup: Row, direction: BusDirection): BusMark | null {
  const a = serverMark(kept, direction);
  const b = serverMark(dup, direction);
  if (!a) return b;
  if (!b) return a;
  if (MARK_RANK[b.status] !== MARK_RANK[a.status]) {
    return MARK_RANK[b.status] > MARK_RANK[a.status] ? b : a;
  }
  if (b.status !== a.status && b.recordedAt && (!a.recordedAt || b.recordedAt > a.recordedAt)) {
    return b;
  }
  return a;
}

/** Merge a duplicate row into the kept row: status/time/marked-by and
 * stops/assignment are filled or upgraded, never lost. */
function mergeBusStudentRow(kept: Row, dup: Row): Row {
  const merged: Row = { ...kept };
  for (const [key, value] of Object.entries(dup)) {
    if (isEmptyValue(merged[key]) && !isEmptyValue(value)) merged[key] = value;
  }
  for (const direction of ['pickup', 'drop'] as const) {
    const winner = winningMark(kept, dup, direction);
    if (!winner) continue;
    if (direction === 'pickup') {
      merged.pickup_status = winner.status;
      if (winner.recordedAt) merged.pickup_time = winner.recordedAt;
      if (winner.markedByName) merged.pickup_marked_by = winner.markedByName;
    } else {
      // drop_status is dropped|not_marked only; the raw mark lives here.
      merged.drop_status_raw = winner.status;
      if (winner.status === 'dropped') merged.drop_status = 'dropped';
      if (winner.recordedAt) merged.drop_time = winner.recordedAt;
      if (winner.markedByName) merged.drop_marked_by = winner.markedByName;
    }
  }
  return merged;
}

/** Dedupe before grouping/counting; first-appearance order is kept. */
export function dedupeBusStudents(students: readonly Row[]): Row[] {
  const byKey = new Map<string, Row>();
  const order: string[] = [];
  for (const row of students) {
    const key = busStudentKey(row);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      order.push(key);
    } else {
      byKey.set(key, mergeBusStudentRow(prev, row));
    }
  }
  return order.map((key) => byKey.get(key)!);
}

export interface BusStopRows {
  stopId: string | null;
  stopName: string;
  stopOrder: number | null;
  students: readonly Row[];
}

/**
 * The one student list for a direction: flat students[] plus every
 * stops[].students copy (stop fields injected when the copy lacks them),
 * deduped by student + route. Display, marks and counts all read this
 * list, so they can never disagree about who is on the bus.
 */
export function combineBusStudentRows(
  flat: readonly Row[],
  stops: readonly BusStopRows[],
  direction: BusDirection,
): Row[] {
  const candidates: Row[] = [...flat];
  for (const stop of stops) {
    for (const row of stop.students) {
      const copy: Row = { ...row };
      if (isEmptyValue(copy.stop_id) && stop.stopId) copy.stop_id = stop.stopId;
      if (isEmptyValue(copy.stop_name)) copy.stop_name = stop.stopName;
      if (isEmptyValue(copy.stop_sequence) && stop.stopOrder !== null) {
        copy.stop_sequence = stop.stopOrder;
      }
      const prefix = direction === 'pickup' ? 'pickup' : 'drop';
      if (isEmptyValue(copy[`${prefix}_stop_id`]) && stop.stopId) {
        copy[`${prefix}_stop_id`] = stop.stopId;
      }
      if (isEmptyValue(copy[`${prefix}_stop_name`])) copy[`${prefix}_stop_name`] = stop.stopName;
      if (isEmptyValue(copy[`${prefix}_stop_sequence`]) && stop.stopOrder !== null) {
        copy[`${prefix}_stop_sequence`] = stop.stopOrder;
      }
      candidates.push(copy);
    }
  }
  return dedupeBusStudents(candidates);
}

export interface QueuedBusMark {
  studentId: string;
  status: BusMarkStatus;
  recordedAt: string;
  markedByName: string | null;
  lastError?: string | null;
}

/**
 * Marks for one direction over the deduped rows: server marks first,
 * then offline queue marks by student id (a queued not_marked undoes a
 * waiting mark). One mark per student, however many copies arrived.
 */
export function busMarksFor(
  students: readonly Row[],
  direction: BusDirection,
  queued: readonly QueuedBusMark[] = [],
): Map<string, BusMark> {
  const map = new Map<string, BusMark>();
  for (const row of dedupeBusStudents(students)) {
    const id = studentIdOf(row);
    if (!id) continue;
    const server = serverMark(row, direction);
    if (server) map.set(id, server);
  }
  for (const item of queued) {
    if (item.status === 'not_marked') {
      map.delete(item.studentId);
    } else {
      map.set(item.studentId, {
        status: item.status,
        recordedAt: item.recordedAt,
        markedByName: item.markedByName,
        pending: true,
        failed: Boolean(item.lastError),
      });
    }
  }
  return map;
}

export interface BusCounts {
  total: number;
  done: number;
  absent: number;
  notBoarded: number;
  remaining: number;
}

/**
 * Big counts for the bus door over deduped students: total,
 * boarded/dropped in this direction, and remaining = not marked in
 * this direction (a morning-boarded student is still remaining for the
 * afternoon drop; an absent student is remaining in neither). Counts
 * always add up: total = done + absent + notBoarded + remaining.
 */
export function busCounts(
  students: readonly Row[],
  marks: ReadonlyMap<string, BusMark>,
  direction: BusDirection,
): BusCounts {
  const unique = dedupeBusStudents(students);
  let done = 0;
  let absent = 0;
  let notBoarded = 0;
  for (const row of unique) {
    const id = studentIdOf(row);
    const mark = id ? marks.get(id) : undefined;
    if (!mark) continue;
    if (mark.status === 'absent') absent += 1;
    else if (mark.status === 'not_boarded') notBoarded += 1;
    else if (statusForDirection(mark.status, direction) === mark.status) done += 1;
  }
  const total = unique.length;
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

/** Stop-wise grouping of deduped students in route order (stop sequence
 * when sent, else first seen). Each student appears under one stop. */
export function groupByStop(students: readonly Row[], direction: BusDirection): StopGroup[] {
  const groups = new Map<string, { stop: string; seq: number; students: Row[] }>();
  dedupeBusStudents(students).forEach((row, index) => {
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
  const unique = dedupeBusStudents(students);
  const needle = query.trim().toLowerCase();
  if (!needle) return unique;
  return unique.filter((row) =>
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
