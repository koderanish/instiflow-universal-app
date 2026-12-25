import type { MyAttendance, MyRoute } from '@staff/types/staff';
import type { ApiClient } from '../client';

export type CheckInResult = { checkIn: string | null; alreadyCheckedIn: boolean };
export type CheckOutResult = { checkIn: string; checkOut: string; workingHours: string | null };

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
    checkIn(token: string): Promise<CheckInResult> {
      return client.post<CheckInResult>('/staff-attendance/self/check-in', { token });
    },
    checkOut(token: string): Promise<CheckOutResult> {
      return client.post<CheckOutResult>('/staff-attendance/self/check-out', { token });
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
