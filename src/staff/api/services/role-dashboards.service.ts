import type { ApiClient } from '../client';

/**
 * Role-dashboard endpoints (bus attendant, support staff, driver extras,
 * staff QR). Some may not be live on the backend yet; callers must show
 * honest loading/empty/error states and never invent data.
 *
 * Assumed contracts:
 * - GET  /transport/attendant/my-bus      -> bus/route/driver/trip summary
 * - GET  /transport/attendant/students    -> students on the attendant's bus
 * - POST /transport/attendant/boarding    { student_id, trip_id, bus_id, status: 'boarded'|'dropped', client_id, recorded_at }
 * - POST /transport/incidents             { type, description, bus_id?, route_id? }
 * - GET  /transport/vehicle-issues        -> own/recent vehicle issues
 * - POST /transport/vehicle-issues        { description, severity }
 * - GET  /transport/emergency-contacts    -> [{ name, role, phone }]
 * - GET  /duties/my/tasks                 -> support tasks (falls back to /duties/my in UI)
 * - PUT  /duties/my/tasks/:id/status      { status }
 * - POST /duties/reports                  { type, description, location? }
 * - GET  /staff-attendance/my-qr          -> { token } opaque employee QR token
 * - POST /staff-attendance/scan           { token } -> marked employee / duplicate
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
  status: 'boarded' | 'dropped';
  busId?: string | null;
  routeId?: string | null;
  tripId?: string | null;
  clientId: string;
  recordedAt: string;
}

export interface ScanResult {
  name: string | null;
  action: string | null;
  duplicate: boolean;
  message: string | null;
}

export function parseScanResult(payload: unknown): ScanResult {
  const row = isRow(payload) ? (isRow(payload.data) ? payload.data : payload) : {};
  const status = (pickText(row, ['status', 'action', 'result']) ?? '').toLowerCase();
  return {
    name: pickText(row, ['employee_name', 'full_name', 'name']),
    action: pickText(row, ['action', 'status']),
    duplicate:
      row.duplicate === true ||
      row.already_marked === true ||
      row.alreadyMarked === true ||
      status.includes('already') ||
      status.includes('duplicate'),
    message: pickText(row, ['message']),
  };
}

export function parseQrToken(payload: unknown): string | null {
  if (typeof payload === 'string' && payload.trim()) return payload.trim();
  if (!isRow(payload)) return null;
  const direct = pickText(payload, [
    'token',
    'qr_token',
    'qrToken',
    'employee_qr_token',
    'qr_code',
    'code',
  ]);
  if (direct) return direct;
  return parseQrToken(payload.data);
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
        status: input.status,
        bus_id: input.busId ?? undefined,
        route_id: input.routeId ?? undefined,
        trip_id: input.tripId ?? undefined,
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
    }): Promise<Row> {
      const payload = await client.post<unknown>('/transport/incidents', {
        type: input.type,
        description: input.description,
        bus_id: input.busId ?? undefined,
        route_id: input.routeId ?? undefined,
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
    /**
     * Opaque employee QR token, or null when the endpoint is not live yet.
     * Hard 10s cap (not the 30s default): the QR screen must answer with a
     * code or a clear message, never spin.
     */
    async myQrToken(signal?: AbortSignal): Promise<string | null> {
      const payload = await client.get<unknown>('/staff-attendance/my-qr', undefined, {
        timeoutMs: 10_000,
        signal,
      });
      return parseQrToken(payload);
    },
    async scanStaffQr(token: string): Promise<ScanResult> {
      const payload = await client.post<unknown>('/staff-attendance/scan', { token });
      return parseScanResult(payload);
    },
  };
}
