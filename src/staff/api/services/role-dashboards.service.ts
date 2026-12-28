import type { ApiClient } from '../client';

/**
 * Role-dashboard endpoints (bus attendant, support staff, driver extras,
 * staff extras). Some may not be live on the backend yet; callers must show
 * honest loading/empty/error states and never invent data.
 *
 * Assumed contracts:
 * - GET  /transport/attendant/my-bus      -> bus/route/driver/trip summary
 * - GET  /transport/attendant/students    -> students on the attendant's bus
 * - POST /transport/attendant/boarding    bus attendance mark, one student:
 *     { student_id, direction: 'pickup'|'drop',
 *       status: 'boarded'|'dropped'|'not_boarded'|'absent'|'not_marked' (undo),
 *       bus_id, route_id, trip_id, stop_id, stop_name,
 *       marked_by_user_id, marked_by_name, client_id, recorded_at }
 *     client_id is stable per queued mark, so a retry is idempotent; a
 *     correction is a new mark for the same student + direction + day and
 *     the latest recorded_at wins. Admin Panel today view reads the same
 *     direction/status/recorded_at/marked-by fields stop-wise.
 * - POST /transport/incidents             { type, description, bus_id?, route_id? }
 * - GET  /transport/vehicle-issues        -> own/recent vehicle issues
 * - POST /transport/vehicle-issues        { description, severity }
 * - GET  /transport/emergency-contacts    -> [{ name, role, phone }]
 * - GET  /duties/my/tasks                 -> support tasks (falls back to /duties/my in UI)
 * - PUT  /duties/my/tasks/:id/status      { status }
 * - POST /duties/reports                  { type, description, location? }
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

export function createRoleDashboardsService(client: ApiClient) {
  return {
    async attendantBus(): Promise<Row | null> {
      const payload = await client.get<unknown>('/transport/attendant/my-bus');
      if (isRow(payload)) return isRow(payload.data) ? payload.data : payload;
      return null;
    },
    async attendantStudents(): Promise<Row[]> {
      return extractRows(await client.get<unknown>('/transport/attendant/students'));
    },
    async postBoarding(input: BoardingEventInput): Promise<Row> {
      const payload = await client.post<unknown>('/transport/attendant/boarding', {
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
      });
      return isRow(payload) ? payload : {};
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
    async updateTaskStatus(id: string, status: string): Promise<Row> {
      const payload = await client.put<unknown>(
        `/duties/my/tasks/${encodeURIComponent(id)}/status`,
        {
          status,
        },
      );
      return isRow(payload) ? payload : {};
    },
    async supportReport(input: {
      type: string;
      description: string;
      location?: string;
    }): Promise<Row> {
      const payload = await client.post<unknown>('/duties/reports', input);
      return isRow(payload) ? payload : {};
    },
  };
}
