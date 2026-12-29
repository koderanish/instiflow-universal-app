import type { ApiClient } from '../client';

/**
 * Role-dashboard endpoints (bus attendant, support staff, driver extras,
 * staff extras). Some may not be live on the backend yet; callers must show
 * honest loading/empty/error states and never invent data.
 *
 * Bus attendant contract (backend attendant.controller):
 * - GET  /transport/attendant/my-bus      -> data { bus, route, driver,
 *     direction: 'pickup'|'drop', trip_status, trip_id, student_count }
 * - GET  /transport/attendant/students?direction=pickup|drop&date=YYYY-MM-DD
 *     -> { data: students with stop/status/pickup/drop fields
 *          (assignment_id, pickup_marked_by, drop_marked_by),
 *          counts/day_counts: { total, boarded, not_boarded, absent,
 *                    dropped, waiting, remaining },
 *          stops: [{ stop_id, stop_name, stop_order, students, counts }] }
 *     The same student arrives in data[] and under stops[].students;
 *     callers dedupe by student + route before grouping/counting
 *     (combineBusStudentRows) and recompute counts from the deduped
 *     rows when rows are present — backend counts are a fallback for
 *     a counts-only payload, never added to the rows.
 * - POST /transport/attendant/boarding    bus attendance mark, one student:
 *     { student_id, direction: 'pickup'|'drop',
 *       status: 'boarded'|'not_boarded'|'absent'|'dropped',
 *       bus_id, route_id, trip_id, stop_id, stop_name,
 *       marked_by_user_id, marked_by_name, client_id (required), recorded_at }
 *     Duplicate or stale marks return 200; a correction is a new mark for
 *     the same student + direction + day and the latest recorded_at wins.
 *     There is no undo status: a synced mark is corrected, not erased.
 * - POST /transport/attendant/boarding/sync { events: [...] } (max 200)
 *     -> data.results[] { client_id, outcome: accepted|duplicate|rejected,
 *        code, error? }; accepted/duplicate leave the queue, rejected stay.
 * - POST /transport/incidents             { type, description, bus_id?, route_id? }
 * - GET  /transport/vehicle-issues        -> own/recent vehicle issues
 * - POST /transport/vehicle-issues        { description, severity }
 * - GET  /transport/emergency-contacts    -> [{ name, role, phone }]
 * Support Staff contract (live backend, base /duties):
 * - GET  /duties/my/tasks                 -> own duties (all dates,
 *     limit 200; ?today=true / ?date= / ?scope= also supported). Row:
 *     { id, employee_id, title, instructions, location, task_date,
 *       duty_date, start_time, end_time,
 *       priority: low|normal|high|urgent,
 *       status: PENDING|IN_PROGRESS|COMPLETED|BLOCKED|CANCELLED,
 *       photo_required, photo_url?, blocked_reason?, started_at?,
 *       blocked_at?, completed_at? }
 * - PUT  /duties/my/tasks/:id/status      { status: IN_PROGRESS|
 *     COMPLETED|BLOCKED, reason? (required when BLOCKED),
 *     photo_base64?, photo_mime?, photo_url?, client_mutation_id } —
 *     photo_base64 is validated server-side (jpeg/png/webp magic
 *     bytes, size cap) and stored as photo_url; photo-required
 *     completion without a photo is 400 PHOTO_REQUIRED; same-status
 *     retry returns the saved row (duplicate: true).
 * - POST /duties/reports                  { type, description,
 *     location?, task_id?, photo_base64?, photo_mime?, photo_url?,
 *     client_mutation_id } — client_mutation_id dedupes retries.
 * - GET  /duties/tasks/candidates         (Admin app) -> eligible
 *     support staff { id, employee_id, name, designation, has_login,
 *     has_support_login } for the assign dropdown.
 * - POST /duties/tasks                    (Admin app) { employee_id,
 *     title, instructions?, location?, task_date, start_time?,
 *     end_time?, priority, photo_required, client_mutation_id }
 * - GET  /duties/tasks?today=true         (Admin app) -> today's
 *     duties with employee_name/employee_designation and status.
 * Staff attendance QR lives in staff.service (display-qr / scan).
 */

export type Row = Record<string, unknown>;

export function isRow(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function extractRows(payload: unknown): Row[] {
  if (Array.isArray(payload)) return payload.filter(isRow);
  if (!isRow(payload)) return [];
  for (const key of [
    'rows',
    'items',
    'results',
    'records',
    'list',
    'students',
    'tasks',
    'contacts',
    'issues',
  ]) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isRow);
  }
  if (isRow(payload.data) || Array.isArray(payload.data)) return extractRows(payload.data);
  return [];
}

export function pickText(row: Row | null | undefined, keys: readonly string[]): string | null {
  if (!row) return null;
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

export interface AttendantCounts {
  total: number;
  boarded: number;
  notBoarded: number;
  absent: number;
  dropped: number;
  waiting: number;
  remaining: number;
}

export interface AttendantStopGroup {
  stopId: string | null;
  stopName: string;
  stopOrder: number | null;
  students: Row[];
}

export interface AttendantStudentsResult {
  students: Row[];
  counts: AttendantCounts | null;
  stops: AttendantStopGroup[];
  direction: 'pickup' | 'drop' | null;
  date: string | null;
}

export interface BoardingSyncResult {
  clientId: string | null;
  outcome: 'accepted' | 'duplicate' | 'rejected';
  error: string | null;
}

function parseCounts(value: unknown): AttendantCounts | null {
  if (!isRow(value)) return null;
  const num = (...keys: string[]) => {
    for (const key of keys) {
      const n = Number(value[key]);
      if (value[key] !== undefined && value[key] !== null && Number.isFinite(n)) return n;
    }
    return 0;
  };
  return {
    total: num('total', 'students', 'total_students', 'student_count'),
    boarded: num('boarded'),
    notBoarded: num('not_boarded'),
    absent: num('absent'),
    dropped: num('dropped'),
    waiting: num('waiting', 'not_marked'),
    remaining: num('remaining', 'not_marked', 'waiting'),
  };
}

export interface BoardingEventInput {
  studentId: string;
  direction: 'pickup' | 'drop';
  status: 'boarded' | 'dropped' | 'not_boarded' | 'absent' | 'not_marked';
  busId?: string | null;
  routeId?: string | null;
  tripId?: string | null;
  stopId?: string | null;
  stopName?: string | null;
  markedByUserId?: string | null;
  markedByName?: string | null;
  clientId: string;
  recordedAt: string;
}

function boardingPayload(input: BoardingEventInput): Row {
  return {
    student_id: input.studentId,
    direction: input.direction,
    status: input.status,
    bus_id: input.busId ?? undefined,
    route_id: input.routeId ?? undefined,
    trip_id: input.tripId ?? undefined,
    stop_id: input.stopId ?? undefined,
    stop_name: input.stopName ?? undefined,
    marked_by_user_id: input.markedByUserId ?? undefined,
    marked_by_name: input.markedByName ?? undefined,
    client_id: input.clientId,
    recorded_at: input.recordedAt,
  };
}

export function createRoleDashboardsService(client: ApiClient) {
  return {
    async attendantBus(): Promise<Row | null> {
      const payload = await client.get<unknown>('/transport/attendant/my-bus');
      if (isRow(payload)) return isRow(payload.data) ? payload.data : payload;
      return null;
    },
    async attendantStudents(
      direction: 'pickup' | 'drop',
      date: string,
    ): Promise<AttendantStudentsResult> {
      const payload = await client.get<unknown>('/transport/attendant/students', {
        direction,
        date,
      });
      const outer = isRow(payload) ? payload : {};
      // Counts/stops may sit beside data[] or inside a wrapped data{}.
      const root =
        isRow(outer.data) &&
        (Array.isArray(outer.data.stops) ||
          isRow(outer.data.counts) ||
          isRow(outer.data.day_counts) ||
          Array.isArray(outer.data.students))
          ? outer.data
          : outer;
      const stopsRaw = Array.isArray(root.stops) ? root.stops.filter(isRow) : [];
      return {
        students: extractRows(payload),
        counts: parseCounts(root.counts ?? root.day_counts),
        stops: stopsRaw.map((stop) => ({
          stopId: pickText(stop, ['stop_id']),
          stopName: pickText(stop, ['stop_name', 'name']) ?? 'Bus stop',
          stopOrder: (() => {
            const raw = pickText(stop, ['stop_order', 'stop_sequence', 'sequence', 'order']);
            return raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : null;
          })(),
          students: Array.isArray(stop.students) ? stop.students.filter(isRow) : [],
        })),
        direction:
          root.direction === 'pickup' || root.direction === 'drop'
            ? root.direction
            : outer.direction === 'pickup' || outer.direction === 'drop'
              ? outer.direction
              : null,
        date: pickText(root, ['date']) ?? pickText(outer, ['date']),
      };
    },
    async postBoarding(input: BoardingEventInput): Promise<Row> {
      const payload = await client.post<unknown>(
        '/transport/attendant/boarding',
        boardingPayload(input),
      );
      return isRow(payload) ? payload : {};
    },
    async postBoardingSync(inputs: BoardingEventInput[]): Promise<BoardingSyncResult[]> {
      const payload = await client.post<unknown>('/transport/attendant/boarding/sync', {
        events: inputs.map(boardingPayload),
      });
      const root = isRow(payload) ? payload : {};
      const data = isRow(root.data) ? root.data : root;
      const results = Array.isArray(data.results) ? data.results.filter(isRow) : [];
      return results.map((row) => ({
        clientId: pickText(row, ['client_id']),
        outcome:
          row.outcome === 'accepted' || row.outcome === 'duplicate' ? row.outcome : 'rejected',
        error: pickText(row, ['error']),
      }));
    },
    async reportIncident(input: {
      type: string;
      description: string;
      busId?: string | null;
      routeId?: string | null;
      tripId?: string | null;
    }): Promise<Row> {
      const payload = await client.post<unknown>('/transport/incidents', {
        type: input.type,
        description: input.description,
        bus_id: input.busId ?? undefined,
        route_id: input.routeId ?? undefined,
        trip_id: input.tripId ?? undefined,
      });
      return isRow(payload) ? payload : {};
    },
    async vehicleIssues(): Promise<Row[]> {
      return extractRows(await client.get<unknown>('/transport/vehicle-issues'));
    },
    async reportVehicleIssue(input: { description: string; severity: string }): Promise<Row> {
      const payload = await client.post<unknown>('/transport/vehicle-issues', input);
      return isRow(payload) ? payload : {};
    },
    async emergencyContacts(): Promise<Row[]> {
      return extractRows(await client.get<unknown>('/transport/emergency-contacts'));
    },
    async supportTasks(): Promise<Row[]> {
      return extractRows(await client.get<unknown>('/duties/my/tasks'));
    },
    async updateTaskStatus(
      id: string,
      status: string,
      extra?: {
        reason?: string | null;
        photoBase64?: string | null;
        clientMutationId?: string;
      },
    ): Promise<Row> {
      const body: Row = { status: status.toUpperCase() };
      if (extra?.reason?.trim() && status.toLowerCase() === 'blocked') {
        body.reason = extra.reason.trim();
      }
      if (extra?.photoBase64) {
        body.photo_base64 = extra.photoBase64;
        body.photo_mime = 'image/jpeg';
      }
      if (extra?.clientMutationId) body.client_mutation_id = extra.clientMutationId;
      const payload = await client.put<unknown>(
        `/duties/my/tasks/${encodeURIComponent(id)}/status`,
        body,
      );
      return isRow(payload) ? payload : {};
    },
    async supportReport(input: {
      type: string;
      description: string;
      location?: string;
      taskId?: string;
      photoBase64?: string | null;
      clientMutationId?: string;
    }): Promise<Row> {
      const payload = await client.post<unknown>('/duties/reports', {
        type: input.type,
        description: input.description,
        ...(input.location ? { location: input.location } : {}),
        ...(input.taskId ? { task_id: Number(input.taskId) || input.taskId } : {}),
        ...(input.photoBase64 ? { photo_base64: input.photoBase64, photo_mime: 'image/jpeg' } : {}),
        ...(input.clientMutationId ? { client_mutation_id: input.clientMutationId } : {}),
      });
      return isRow(payload) ? payload : {};
    },
  };
}
