export type AttendanceStatus = 'present' | 'absent' | 'late' | 'on_leave';

export interface AttendanceDay {
  date: string;
  status: AttendanceStatus;
  check_in: string | null;
  check_out: string | null;
}

export interface TodayAttendance {
  status: AttendanceStatus;
  check_in: string | null;
  check_out: string | null;
  working_hours: string | null;
}

/** GET /api/staff-attendance/me */
export interface MyAttendance {
  employee: { name: string; designation: string | null; department: string | null };
  today: TodayAttendance | null;
  month: string;
  days: AttendanceDay[];
}

export type DriverStopStatus = 'upcoming' | 'arrived' | 'departed';

export interface DriverRouteStop {
  id: number;
  name: string;
  order: number;
  lat: number | null;
  lng: number | null;
  landmark: string | null;
  arrivalTime: string | null;
  status: DriverStopStatus;
  arrivedAt: string | null;
  departedAt: string | null;
}

export interface RouteStudent {
  id?: number | string;
  name: string;
  className?: string | null;
  stopName?: string | null;
}

/** Backend GPS honesty for the assigned route. */
export type GpsStatus = 'live' | 'stale' | 'no_location' | 'no_active_trip';

/** Active server trip on the assigned route, when one is running. */
export interface ServerTrip {
  id: number | string | null;
  routeId: number | null;
  startedAt: string | null;
  status: string | null;
}

/** GET /api/transport/my-route (404 = no route assigned). */
export interface MyRoute {
  routeId: number;
  name: string;
  startTime: string | null;
  vehicle: string | null;
  vehicleId: number | string | null;
  driverName: string | null;
  students: number;
  stops?: DriverRouteStop[];
  /** Read-only student names when the backend sends them; count-only until then. */
  studentList?: RouteStudent[];
  /** Active server trip, null when no trip is running. */
  trip: ServerTrip | null;
  gpsStatus: GpsStatus;
  /** Last server-known bus position, when any. */
  location: { lat: number; lng: number; recordedAt: string | null } | null;
}

/** Own payslip row from GET /api/payroll/my (every status, newest first). */
export interface MyPayslip {
  id: string;
  employeeId: number | string | null;
  name: string;
  department: string | null;
  basicPay: string | number | null;
  extraPay: string | number | null;
  deductions: string | number | null;
  netPay: string | number | null;
  status: string;
  month: string | null;
  source?: string | null;
  breakdown?: {
    lines?: { label: string; amount: number; source: string }[];
    workingDays?: number;
    paidDays?: number;
    unpaidDays?: number;
    perDayRate?: number;
  } | null;
  createdAt: string;
}

export type DutyStatus = 'assigned' | 'accepted' | 'completed' | 'cancelled';

/** Own duty row from GET /api/duties/my. */
export interface MyDuty {
  id: number;
  employee_id: number;
  duty_type: string;
  duty_label: string | null;
  duty_date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  status: DutyStatus;
  allowance: string | number | null;
  expected_allowance?: string | number | null;
  notes: string | null;
}

export interface DutyWalletEntry {
  id: number;
  duty_type: string;
  duty_label: string;
  duty_date: string;
  status: DutyStatus;
  amount: number;
  payout_status: 'paid' | 'pending_payout' | 'upcoming' | 'none';
  payroll_month: string;
}

export interface DutyWallet {
  earned: number;
  paid: number;
  pending_payout: number;
  upcoming: number;
  completed_count: number;
  active_count: number;
  entries: DutyWalletEntry[];
}
