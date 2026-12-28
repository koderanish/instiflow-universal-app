import {
  parseDisplayQr,
  parseScanQrResult,
  parseSchoolLocation,
  type DisplayQr,
  type ScanQrResult,
  type SchoolLocation,
} from '@staff/lib/attendance-qr';
import type {
  DriverRouteStop,
  GpsStatus,
  MyAttendance,
  MyRoute,
  ServerTrip,
} from '@staff/types/staff';
import { mapMyLeaveList, type MyLeaveRequest } from '@teacher/features/leave/model';
import type { ApiClient } from '../client';

export type ScanLocation = { latitude: number; longitude: number; accuracy: number | null };
export type ScanLocationStatus = 'granted' | 'denied' | 'unavailable';

export type LocationFix = {
  routeId: number;
  lat: number;
  lng: number;
  heading: number | null;
  speedKmh: number | null;
  accuracyM: number | null;
  recordedAt: string;
};


type Row = Record<string, unknown>;

const isRow = (v: unknown): v is Row => v !== null && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};
const text = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null;
const pick = (row: Row, keys: readonly string[]): unknown => {
  for (const key of keys) if (row[key] !== undefined && row[key] !== null) return row[key];
  return null;
};

const GPS_STATUSES: readonly GpsStatus[] = ['live', 'stale', 'no_location', 'no_active_trip'];

export function mapServerTrip(raw: unknown): ServerTrip | null {
  if (!isRow(raw)) return null;
  return {
    id: (pick(raw, ['id', 'trip_id']) as number | string | null) ?? null,
    routeId: num(pick(raw, ['route_id', 'routeId'])),
    startedAt: text(pick(raw, ['started_at', 'startedAt', 'start_time'])),
    status: text(pick(raw, ['status'])),
  };
}

function mapStop(raw: unknown, index: number): DriverRouteStop | null {
  if (!isRow(raw)) return null;
  const id = num(pick(raw, ['id', 'stop_id']));
  if (id === null) return null;
  const statusRaw = (text(pick(raw, ['status'])) ?? 'upcoming').toLowerCase();
  return {
    id,
    name: text(pick(raw, ['name', 'stop_name', 'title'])) ?? `Stop ${index + 1}`,
    order: num(pick(raw, ['order', 'sequence', 'stop_order', 'sort_order'])) ?? index + 1,
    lat: num(pick(raw, ['lat', 'latitude'])),
    lng: num(pick(raw, ['lng', 'longitude', 'long'])),
    landmark: text(pick(raw, ['landmark', 'address'])),
    arrivalTime: text(pick(raw, ['arrival_time', 'arrivalTime', 'time', 'scheduled_time'])),
    status: statusRaw === 'arrived' || statusRaw === 'departed' ? statusRaw : 'upcoming',
    arrivedAt: text(pick(raw, ['arrived_at', 'arrivedAt'])),
    departedAt: text(pick(raw, ['departed_at', 'departedAt'])),
  };
}

/**
 * GET /transport/my-route contract (backend 24edb8e):
 * { route_id, route_name, vehicle_id/bus_id, vehicle_name/no, driver_id/name,
 *   student_count, stops[], trip|null, gps_status, location }
 * CamelCase spellings are accepted too so either backend shape works.
 */
export function mapMyRoute(raw: unknown): MyRoute | undefined {
  const row = isRow(raw) && isRow(raw.data) ? raw.data : raw;
  if (!isRow(row)) return undefined;
  const routeId = num(pick(row, ['route_id', 'routeId', 'id']));
  if (routeId === null) return undefined;
  const stopsRaw = pick(row, ['stops']);
  const stops = Array.isArray(stopsRaw)
    ? stopsRaw.map(mapStop).filter((stop): stop is DriverRouteStop => stop !== null)
    : [];
  const studentListRaw = pick(row, ['student_list', 'studentList', 'students_list']);
  const studentList = Array.isArray(studentListRaw)
    ? studentListRaw
        .filter(isRow)
        .map((student) => ({
          id: (pick(student, ['id', 'student_id']) as number | string | null) ?? undefined,
          name: text(pick(student, ['name', 'student_name', 'full_name'])) ?? '',
          className: text(pick(student, ['class_name', 'className', 'class'])),
          stopName: text(pick(student, ['stop_name', 'stopName', 'stop'])),
        }))
        .filter((student) => student.name)
    : undefined;
  const gpsRaw = text(pick(row, ['gps_status', 'gpsStatus']));
  const trip = mapServerTrip(pick(row, ['trip']));
  const locationRaw = pick(row, ['location', 'last_location']);
  const location =
    isRow(locationRaw) &&
    num(pick(locationRaw, ['lat', 'latitude'])) !== null &&
    num(pick(locationRaw, ['lng', 'longitude'])) !== null
      ? {
          lat: num(pick(locationRaw, ['lat', 'latitude'])) as number,
          lng: num(pick(locationRaw, ['lng', 'longitude'])) as number,
          recordedAt: text(pick(locationRaw, ['recorded_at', 'recordedAt', 'updated_at'])),
        }
      : null;
  return {
    routeId,
    name: text(pick(row, ['route_name', 'name'])) ?? 'Your route',
    startTime: text(pick(row, ['start_time', 'startTime'])),
    vehicle: text(pick(row, ['vehicle_name', 'vehicle_no', 'vehicle_number', 'vehicle', 'bus_number'])),
    vehicleId: (pick(row, ['vehicle_id', 'bus_id', 'vehicleId']) as number | string | null) ?? null,
    driverName: text(pick(row, ['driver_name', 'driverName'])),
    students: num(pick(row, ['student_count', 'students', 'students_count'])) ?? studentList?.length ?? 0,
    stops,
    studentList,
    trip,
    gpsStatus:
      gpsRaw && (GPS_STATUSES as readonly string[]).includes(gpsRaw)
        ? (gpsRaw as GpsStatus)
        : trip
          ? location
            ? 'stale'
            : 'no_location'
          : 'no_active_trip',
    location,
  };
}

export interface TripStartResult {
  trip: ServerTrip | null;
  duplicate: boolean;
}

export function mapTripStart(raw: unknown): TripStartResult {
  const row = isRow(raw) && isRow(raw.data) ? raw.data : raw;
  if (!isRow(row)) return { trip: null, duplicate: false };
  return {
    trip: mapServerTrip(pick(row, ['trip']) ?? row),
    duplicate: row.duplicate === true,
  };
}

export function createStaffService(client: ApiClient) {
  return {
    myAttendance(month?: string): Promise<MyAttendance | undefined> {
      return client.get<MyAttendance>('/staff-attendance/me', month ? { month } : undefined);
    },
    /**
     * Principal/Admin: fresh dynamic QR to display (changes every 10s).
     * POST /staff-attendance/display-qr
     */
    async displayQr(signal?: AbortSignal): Promise<DisplayQr> {
      const payload = await client.post<unknown>('/staff-attendance/display-qr', {}, {
        timeoutMs: 10_000,
        signal,
      });
      const parsed = parseDisplayQr(payload);
      if (!parsed) throw new Error('QR did not load. Please try again.');
      return parsed;
    },
    /**
     * Staff: scan the Principal's dynamic QR to check in / out.
     * POST /staff-attendance/scan { token, location, location_status }
     */
    async scanAttendanceQr(input: {
      token: string;
      location: ScanLocation | null;
      locationStatus: ScanLocationStatus;
    }): Promise<ScanQrResult> {
      const payload = await client.post<unknown>('/staff-attendance/scan', {
        token: input.token,
        location: input.location,
        location_status: input.locationStatus,
      });
      return parseScanQrResult(payload);
    },
    /**
     * Admin/Principal: saved school point + radius for the hard geofence.
     * GET /staff-attendance/school-location
     */
    async schoolLocation(): Promise<SchoolLocation> {
      const payload = await client.get<unknown>('/staff-attendance/school-location');
      return parseSchoolLocation(payload);
    },
    /**
     * Admin/Principal: save school point + radius.
     * PUT /staff-attendance/school-location { latitude, longitude, radius_meters }
     */
    async saveSchoolLocation(input: {
      latitude: number;
      longitude: number;
      radiusMeters: number;
    }): Promise<SchoolLocation> {
      const payload = await client.put<unknown>('/staff-attendance/school-location', {
        latitude: input.latitude,
        longitude: input.longitude,
        radius_meters: input.radiusMeters,
      });
      const parsed = parseSchoolLocation(payload);
      // Some backends answer with only a success message; the point we just
      // saved is then the saved state.
      return parsed.configured
        ? parsed
        : {
            latitude: input.latitude,
            longitude: input.longitude,
            radiusMeters: input.radiusMeters,
            configured: true,
          };
    },
    /** 404 = no route assigned to this driver. */
    async myRoute(): Promise<MyRoute | undefined> {
      return mapMyRoute(await client.get<unknown>('/transport/my-route'));
    },
    /**
     * POST /transport/trip/start { route_id?, client_id?, lat?, lng? }
     * Starting again returns 200 { duplicate: true } with the same trip.
     */
    async startTrip(input: {
      routeId: number;
      clientId: string;
      lat?: number;
      lng?: number;
    }): Promise<TripStartResult> {
      return mapTripStart(
        await client.post<unknown>('/transport/trip/start', {
          route_id: input.routeId,
          client_id: input.clientId,
          ...(input.lat !== undefined && input.lng !== undefined
            ? { lat: input.lat, lng: input.lng }
            : {}),
        }),
      );
    },
    /** POST /transport/trip/end — idempotent, repeats return duplicate: true. */
    async endTrip(): Promise<TripStartResult> {
      return mapTripStart(await client.post<unknown>('/transport/trip/end', {}));
    },
    /** GET /transport/trip/current — the active server trip, if any. */
    async currentTrip(): Promise<ServerTrip | null> {
      const payload = await client.get<unknown>('/transport/trip/current');
      const row = isRow(payload) && isRow(payload.data) ? payload.data : payload;
      if (!isRow(row)) return null;
      return mapServerTrip(pick(row, ['trip']) ?? row);
    },
    postLocation(fix: LocationFix): Promise<void> {
      return client.post<void>('/transport/location', fix);
    },
    markStopStatus(stopId: number, status: 'arrived' | 'departed'): Promise<unknown> {
      return client.post<unknown>(`/transport/stops/${stopId}/status`, { status });
    },
    /**
     * Own staff leave, same contract as the Teacher app:
     * GET /leave-requests?type=staff&mine=true (other owners filtered out).
     */
    async myLeave(myIds: readonly number[]): Promise<MyLeaveRequest[]> {
      return mapMyLeaveList(
        await client.get<unknown>('/leave-requests', { type: 'staff', mine: 'true' }),
        myIds,
      );
    },
    /** POST /leave-requests { type: 'staff', leave_type, start_date, end_date, reason } */
    async applyLeave(input: {
      leaveType: string;
      fromDate: string;
      toDate: string;
      reason: string;
    }): Promise<void> {
      await client.post<unknown>('/leave-requests', {
        type: 'staff',
        leave_type: input.leaveType,
        start_date: input.fromDate,
        end_date: input.toDate,
        reason: input.reason,
      });
    },
    /** GET /notices — school notices, read-only for staff. */
    notices(): Promise<unknown> {
      return client.get<unknown>('/notices');
    },
  };
}
