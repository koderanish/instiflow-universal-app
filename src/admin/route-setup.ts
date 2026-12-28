import { isRecord, pickText, type AdminRecord } from './api';

/**
 * Admin route setup — pure parsing/builders for the Routes detail panel.
 *
 * Backend contracts (InstiFlow-Backend, already live):
 * - GET    /routes/:id                     -> data { id: 'RTE-001', name,
 *     vehicleId, vehicle, vehicleNo, driverId: 'DRV-001', driver,
 *     stopsList: [{ id, name, landmark, time, students }],
 *     students: [{ id, name, grade, section, pickupStop }] }
 *     (attendant fields are read defensively: attendantId/attendant_id/
 *      attendantEmployeeId + attendant/attendant_name, and the current
 *      attendant also comes from GET /transport/attendant/assignments)
 * - PUT    /routes/:id/assign-vehicle      { vehicleId }  (null = unassign)
 * - PUT    /routes/:id/assign-driver       { driverId }   (null = unassign)
 * - PUT    /routes/:id/stops               { stopsList: [{ name, landmark?, time? }] }
 *     Order in the array is the stop order. Removing a stop that still
 *     has students is a 409 from the backend.
 * - PUT    /routes/:id/students            { students: [{ studentId, pickupStop }] }
 *     Replaces the whole route list; a student on another route is moved.
 * - GET    /routes/unassigned-students     students on no route yet
 * - POST   /transport/attendant/assignments { employee_id, route_id, vehicle_id? }
 * - DELETE /transport/attendant/assignments/:id
 *
 * Attendant app then reads the same assignment:
 * GET /transport/attendant/my-bus + /transport/attendant/students
 * (route_students of the assigned route, grouped by stop).
 */

export interface RouteStop {
  id: string | null;
  name: string;
  landmark: string;
  /** HH:MM or '' when the backend has no time ('—'). */
  time: string;
  students: number;
}

export interface RouteStudent {
  id: string;
  name: string;
  classLabel: string;
  stopName: string;
}

export interface RouteDetail {
  id: string;
  name: string;
  vehicleId: string | null;
  vehicleLabel: string;
  driverId: string | null;
  driverLabel: string;
  attendantEmployeeId: string | null;
  attendantLabel: string;
  stops: RouteStop[];
  students: RouteStudent[];
}

export interface SetupOption {
  value: string;
  label: string;
}

/** 'RTE-001' / 'VH-2' / 'DRV-003' / 4 -> 1 / 2 / 3 / 4; junk -> null. */
export function numericId(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return Math.trunc(value);
  if (typeof value !== 'string') return null;
  const digits = value.trim().replace(/^[A-Za-z]+-0*/, '');
  if (!/^\d+$/.test(digits)) return null;
  const parsed = Number(digits);
  return parsed > 0 ? parsed : null;
}

function unwrap(payload: AdminRecord): AdminRecord {
  return isRecord(payload.data) ? payload.data : payload;
}

function cleanLabel(value: string | null): string {
  return value && value !== '—' ? value : '';
}

export function parseRouteDetail(payload: AdminRecord): RouteDetail {
  const route = unwrap(payload);
  const stopsRaw = Array.isArray(route.stopsList)
    ? route.stopsList
    : Array.isArray(route.stops)
      ? route.stops
      : [];
  const studentsRaw = Array.isArray(route.students) ? route.students : [];
  const attendantNested = isRecord(route.attendant) ? route.attendant : null;
  return {
    id: pickText(route, ['id']) ?? '',
    name: pickText(route, ['name', 'route_name']) ?? 'Route',
    vehicleId: pickText(route, ['vehicleId', 'vehicle_id']),
    vehicleLabel: cleanLabel(pickText(route, ['vehicle', 'vehicle_name', 'vehicleNo', 'vehicle_no'])),
    driverId: pickText(route, ['driverId', 'driver_id']),
    driverLabel: cleanLabel(pickText(route, ['driver', 'driver_name'])),
    attendantEmployeeId:
      pickText(route, ['attendantEmployeeId', 'attendant_employee_id', 'attendantId', 'attendant_id']) ??
      (attendantNested ? pickText(attendantNested, ['employee_id', 'id']) : null),
    attendantLabel: cleanLabel(
      pickText(route, ['attendant_name', 'attendantName']) ??
        (attendantNested ? pickText(attendantNested, ['name', 'employee_name', 'full_name']) : null) ??
        (typeof route.attendant === 'string' ? route.attendant : null),
    ),
    stops: stopsRaw.filter(isRecord).map((stop) => ({
      id: pickText(stop, ['id', 'stop_id']),
      name: pickText(stop, ['name', 'stop_name']) ?? 'Stop',
      landmark: pickText(stop, ['landmark']) ?? '',
      time: cleanLabel(pickText(stop, ['time', 'arrivalTime', 'arrival_time'])),
      students: Number(stop.students ?? stop.students_count ?? 0) || 0,
    })),
    students: studentsRaw.filter(isRecord).map((student) => ({
      id: pickText(student, ['id', 'student_id', 'studentId']) ?? '',
      name: pickText(student, ['name', 'full_name', 'student_name']) ?? 'Student',
      classLabel: [pickText(student, ['grade', 'class_name', 'class']), pickText(student, ['section', 'section_name'])]
        .filter(Boolean)
        .join(' '),
      stopName: pickText(student, ['pickupStop', 'stopName', 'stop_name']) ?? '',
    })).filter((student) => student.id),
  };
}

function personName(row: AdminRecord): string {
  const direct = pickText(row, ['full_name', 'name', 'employee_name', 'driver_name']);
  if (direct) return direct;
  return [pickText(row, ['first_name']), pickText(row, ['last_name'])].filter(Boolean).join(' ');
}

export function busOptions(rows: readonly AdminRecord[]): SetupOption[] {
  return rows.flatMap((row) => {
    const id = pickText(row, ['id', 'vehicle_id']);
    if (!id) return [];
    const name = pickText(row, ['name', 'vehicle_name']);
    const number = pickText(row, ['number', 'vehicle_no', 'vehicleNo', 'plate', 'registration_no']);
    const label = [name, number].filter((part, i, arr) => !!part && arr.indexOf(part) === i).join(' · ');
    return [{ value: id, label: label || `Bus ${id}` }];
  });
}

export function driverOptions(rows: readonly AdminRecord[]): SetupOption[] {
  return rows.flatMap((row) => {
    const id = pickText(row, ['id', 'driver_id']);
    if (!id) return [];
    return [{ value: id, label: personName(row) || `Driver ${id}` }];
  });
}

/**
 * Job-key normalizer: 'Bus Attendant', ' bus_attendant ', 'BUS_ATTENDANT',
 * 'BUS ATTENDANT' (badge), 'Bus-Attendant', 'busAttendant' all become
 * 'bus_attendant'.
 */
export function normalizeJobKey(value: unknown): string {
  return String(value ?? '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function isBusAttendantSignal(value: unknown): boolean {
  const key = normalizeJobKey(value);
  if (!key || key.includes('water_attendant')) return false;
  return ['bus_attendant', 'attendant', 'bus_helper', 'conductor'].includes(key)
    || key.includes('bus_attendant')
    || key.includes('bus_helper');
}

const JOB_FIELDS = [
  'designation', 'work', 'work_type', 'job', 'job_title', 'title',
  'role', 'role_name', 'role_code', 'base_role', 'preset', 'kaam',
  'badge', 'badge_label', 'badge_text', 'category', 'staff_type',
] as const;
const JOB_LIST_FIELDS = [
  'role_codes', 'role_names', 'roles', 'badges', 'designations', 'works',
] as const;

function jobSignals(row: AdminRecord): unknown[] {
  const values: unknown[] = [];
  const push = (value: unknown) => {
    if (typeof value === 'string' || typeof value === 'number') values.push(value);
    else if (isRecord(value)) {
      for (const key of ['name', 'code', 'role', 'label', 'id', 'title']) push(value[key]);
    }
  };
  for (const key of JOB_FIELDS) push(row[key]);
  for (const key of JOB_LIST_FIELDS) {
    const value = row[key];
    if (Array.isArray(value)) value.forEach(push);
    else push(value);
  }
  return values;
}

/**
 * Is this staff row a Bus Attendant who may be picked for a route?
 * Checks EVERY field the job can hide in, never just the first
 * non-empty one: designation 'Bus Attendant' alongside work/role
 * 'bus_attendant' / 'BUS_ATTENDANT', a BUS ATTENDANT badge or
 * role_codes must appear even when another field is generic
 * ('Support Staff', 'Non-Academic'). Department 'Transport' alone is
 * not a signal (drivers live there too). Status Active/blank counts.
 */
export function isBusAttendantStaff(row: AdminRecord): boolean {
  const status = normalizeJobKey(row.status ?? row.employment_status ?? row.employee_status);
  if (status && !['active', 'on_leave', 'onleave', 'leave'].includes(status)) return false;
  if (row.has_attendant_role === true || row.isAttendant === true || row.is_attendant === true) {
    return true;
  }
  return jobSignals(row).some(isBusAttendantSignal);
}

function attendantOption(row: AdminRecord): SetupOption | null {
  const id = pickText(row, ['employee_id', 'employeeId', 'attendant_employee_id', 'id']);
  if (!id) return null;
  return { value: id, label: personName(row) || `Attendant ${id}` };
}

/** Only Bus Attendant staff can be picked; other staff never appear. */
export function attendantOptions(rows: readonly AdminRecord[]): SetupOption[] {
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    if (!isBusAttendantStaff(row)) return [];
    const option = attendantOption(row);
    if (!option || seen.has(option.value)) return [];
    seen.add(option.value);
    return [option];
  });
}

/**
 * Attendants from GET /routes/setup-options (backend-filtered list).
 * That payload is an aggregate { buses, drivers, attendants, ... } —
 * the generic row extractor would return buses, so attendants are
 * read by name here. Dedicated rows count even with no job field.
 */
export function setupOptionsAttendants(payload: AdminRecord): SetupOption[] {
  const data = isRecord(payload.data) ? payload.data : payload;
  const rows = Array.isArray(data.attendants)
    ? data.attendants
    : Array.isArray(data.attendantStaff)
      ? data.attendantStaff
      : [];
  const seen = new Set<string>();
  return rows.filter(isRecord).flatMap((row) => {
    const status = normalizeJobKey(row.status);
    if (status && !['active', 'on_leave', 'onleave', 'leave'].includes(status)) return [];
    const option = attendantOption(row);
    if (!option || seen.has(option.value)) return [];
    seen.add(option.value);
    return [option];
  });
}

/** Union of attendant options from both sources, deduped by employee id. */
export function mergeAttendantOptions(
  ...lists: readonly (readonly SetupOption[])[]
): SetupOption[] {
  const byId = new Map<string, SetupOption>();
  for (const list of lists) {
    for (const option of list) {
      if (!byId.has(option.value)) byId.set(option.value, option);
    }
  }
  return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export function routeOptions(rows: readonly AdminRecord[]): SetupOption[] {
  return rows.flatMap((row) => {
    const id = pickText(row, ['id', 'route_id']);
    if (!id) return [];
    return [{ value: id, label: pickText(row, ['name', 'route_name']) ?? `Route ${id}` }];
  });
}

/** Current attendant for a route from GET /transport/attendant/assignments. */
export function attendantForRoute(
  assignments: readonly AdminRecord[],
  routeId: string,
): { assignmentId: string; employeeId: string; label: string } | null {
  const wanted = numericId(routeId);
  for (const row of assignments) {
    if (wanted === null || numericId(row.route_id ?? row.routeId) !== wanted) continue;
    const assignmentId = pickText(row, ['id']);
    const employeeId = pickText(row, ['employee_id', 'employeeId']);
    if (!assignmentId || !employeeId) continue;
    return { assignmentId, employeeId, label: personName(row) };
  }
  return null;
}

export function moveStop(stops: readonly RouteStop[], index: number, delta: -1 | 1): RouteStop[] {
  const next = [...stops];
  const target = index + delta;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  const current = next[index];
  const other = next[target];
  if (!current || !other) return next;
  next[index] = other;
  next[target] = current;
  return next;
}

/** Throws a short English message the panel shows as-is. */
export function addStop(stops: readonly RouteStop[], name: string, time: string): RouteStop[] {
  const clean = name.trim();
  if (!clean) throw new Error('Stop name is required.');
  if (stops.some((stop) => stop.name.toLowerCase() === clean.toLowerCase())) {
    throw new Error(`"${clean}" is already a stop on this route.`);
  }
  const cleanTime = time.trim();
  if (cleanTime && !/^\d{1,2}:\d{2}$/.test(cleanTime)) {
    throw new Error('Stop time must look like 07:30.');
  }
  return [...stops, { id: null, name: clean, landmark: '', time: cleanTime, students: 0 }];
}

export function buildStopsBody(stops: readonly RouteStop[]): Record<string, unknown> {
  return {
    stopsList: stops.map((stop) => ({
      name: stop.name,
      ...(stop.landmark ? { landmark: stop.landmark } : {}),
      ...(stop.time ? { time: stop.time } : {}),
    })),
  };
}

export function buildStudentsBody(students: readonly RouteStudent[]): Record<string, unknown> {
  return {
    students: students.map((student) => ({
      studentId: numericId(student.id) ?? student.id,
      ...(student.stopName ? { pickupStop: student.stopName } : {}),
    })),
  };
}

/** Add selected students at one stop; already-on-route students keep their stop unless re-picked. */
export function mergeStudents(
  current: readonly RouteStudent[],
  selected: readonly { id: string; name: string; classLabel: string }[],
  stopName: string,
): RouteStudent[] {
  if (!stopName) throw new Error('Pick a stop first. Add a stop if this route has none.');
  if (selected.length === 0) throw new Error('Select at least one student.');
  const byId = new Map(current.map((student) => [student.id, student]));
  for (const student of selected) {
    byId.set(student.id, { ...student, stopName });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function changeStudentStop(
  current: readonly RouteStudent[],
  studentId: string,
  stopName: string,
): RouteStudent[] {
  return current.map((student) =>
    student.id === studentId ? { ...student, stopName } : student,
  );
}

export function removeStudent(
  current: readonly RouteStudent[],
  studentId: string,
): RouteStudent[] {
  return current.filter((student) => student.id !== studentId);
}

/** Search-result / unassigned rows -> pickable student. */
export function studentChoice(row: AdminRecord): { id: string; name: string; classLabel: string } | null {
  const id = pickText(row, ['id', 'student_id', 'studentId']);
  if (!id) return null;
  return {
    id,
    name: pickText(row, ['full_name', 'name', 'student_name']) ?? 'Student',
    classLabel: [pickText(row, ['class_name', 'grade', 'class']), pickText(row, ['section_name', 'section'])]
      .filter(Boolean)
      .join(' '),
  };
}

/** Add Staff: selected bus/route become the assigned_area text the backend matches. */
export function vehicleRouteText(busLabel: string, routeLabel: string): string {
  return [busLabel, routeLabel].filter(Boolean).join(' · ');
}
