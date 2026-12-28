import {
  parseDisplayQr,
  parseScanQrResult,
  type DisplayQr,
  type ScanQrResult,
} from '@staff/lib/attendance-qr';
import type { MyAttendance, MyRoute } from '@staff/types/staff';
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
    myRoute(): Promise<MyRoute | undefined> {
      return client.get<MyRoute>('/transport/my-route');
    },
    postLocation(fix: LocationFix): Promise<void> {
      return client.post<void>('/transport/location', fix);
    },
    markStopStatus(stopId: number, status: 'arrived' | 'departed'): Promise<unknown> {
      return client.post<unknown>(`/transport/stops/${stopId}/status`, { status });
    },
  };
}
