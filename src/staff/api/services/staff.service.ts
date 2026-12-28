import {
  parseDisplayQr,
  parseScanQrResult,
  parseSchoolLocation,
  type DisplayQr,
  type ScanQrResult,
  type SchoolLocation,
} from '@staff/lib/attendance-qr';
import type { MyAttendance, MyRoute } from '@staff/types/staff';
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
    myRoute(): Promise<MyRoute | undefined> {
      return client.get<MyRoute>('/transport/my-route');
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
