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
 *     -> { data: students with stop/status/pickup/drop fields,
 *          counts: { total, boarded, not_boarded, absent, dropped,
 *                    waiting, remaining },
 *          stops: [{ stop_id, stop_name, stop_order, students, counts }] }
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
 * Support Staff contract (assumed; backend phase owns these routes):
 * - GET  /duties/my/tasks                 -> my duties: today, upcoming and
 *     recent history in one list. Row: { id, title, location, duty_date,
 *     start_time, end_time, instructions, priority: low|normal|high,
 *     status: assigned|in_progress|blocked|completed|cancelled,
 *     photo_required, photo_url?, blocked_reason? }
 * - PUT  /duties/my/tasks/:id/status      { status, note?, blocked_reason?,
 *     photo_base64?, photo_mime?, client_id } — client_id makes a retried
 *     offline update idempotent; photo is required server-side too when
 *     photo_required is true and no photo_url is saved yet.
 * - POST /duties/reports                  { type, description, location?,
 *     duty_id? } — problem report, optionally tied to one duty.
 * - POST /duties/tasks                    (Admin app) { title, employee_id,
 *     duty_date, start_time?, location?, instructions?, priority,
 *     photo_required } — assign one duty to one support staff member.
 * - GET  /duties/tasks?date=YYYY-MM-DD    (Admin app) -> that day's duties
 *     with employee_name/designation and status, for the today list.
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
  const num = (key: string) => {
    const n = Number(value[key]);
    return Number.isFinite(n) ? n : 0;
  };
  return {
    total: num('total'),
    boarded: num('boarded'),
    notBoarded: num('not_boarded'),
    absent: num('absent'),
    dropped: num('dropped'),
    waiting: num('waiting'),
    remaining: num('remaining'),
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
      const root = isRow(payload) ? payload : {};
      const stopsRaw = Array.isArray(root.stops) ? root.stops.filter(isRow) : [];
      return {
        students: extractRows(payload),
        counts: parseCounts(root.counts),
        stops: stopsRaw.map((stop) => ({
          stopId: pickText(stop, ['stop_id']),
          stopName: pickText(stop, ['stop_name', 'name']) ?? 'Bus stop',
          stopOrder:
            pickText(stop, ['stop_order']) !== null ? Number(pickText(stop, ['stop_order'])) : null,
          students: Array.isArray(stop.students) ? stop.students.filter(isRow) : [],
        })),
        direction: root.direction === 'pickup' || root.direction === 'drop' ? root.direction : null,
        date: pickText(root, ['date']),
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
        note?: string | null;
        photoBase64?: string | null;
        clientId?: string;
      },
    ): Promise<Row> {
      const body: Row = { status };
      if (extra?.note?.trim()) {
        body.note = extra.note.trim();
        if (status === 'blocked') body.blocked_reason = extra.note.trim();
      }
      if (extra?.photoBase64) {
        body.photo_base64 = extra.photoBase64;
        body.photo_mime = 'image/jpeg';
      }
      if (extra?.clientId) body.client_id = extra.clientId;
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
      dutyId?: string;
    }): Promise<Row> {
      const payload = await client.post<unknown>('/duties/reports', {
        type: input.type,
        description: input.description,
        location: input.location,
        duty_id: input.dutyId,
      });
      return isRow(payload) ? payload : {};
    },
  };
}
