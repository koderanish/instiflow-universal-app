/**
 * Add Staff job options for the Admin app — same jobs as the Admin Panel.
 * Category, department, designation and login access are derived from the
 * job by the backend (`work`), so the form only asks name, contact, job and
 * the one detail that job needs (vehicle/route, support designation).
 */

export interface StaffJob {
  id: string;
  label: string;
  category: 'Academic' | 'Non-Academic';
  department: string;
  accessSummary: string;
  /** Vehicle / route text is asked and sent as assigned_area. */
  needsVehicleRoute?: boolean;
}

export const STAFF_JOBS: readonly StaffJob[] = [
  { id: 'teacher', label: 'Teacher', category: 'Academic', department: 'Academic', accessSummary: 'Classes, attendance, marks (app)' },
  { id: 'accountant', label: 'Accountant', category: 'Non-Academic', department: 'Accounts', accessSummary: 'Fees, receipts, dues, finance reports' },
  { id: 'driver', label: 'Driver', category: 'Non-Academic', department: 'Transport', accessSummary: 'My route and student list (app)', needsVehicleRoute: true },
  { id: 'bus_attendant', label: 'Bus Attendant', category: 'Non-Academic', department: 'Transport', accessSummary: 'Bus attendance (app)', needsVehicleRoute: true },
  { id: 'clerk', label: 'Clerk', category: 'Non-Academic', department: 'Administration', accessSummary: 'Students view, admissions enquiry, guardians, office work' },
  { id: 'librarian', label: 'Librarian', category: 'Academic', department: 'Library', accessSummary: 'Library records, students view' },
  { id: 'peon', label: 'Peon', category: 'Non-Academic', department: 'Support', accessSummary: 'Staff record, attendance, payroll' },
  { id: 'support_staff', label: 'Support Staff', category: 'Non-Academic', department: 'Support', accessSummary: 'Duties (app)' },
  { id: 'principal', label: 'Principal', category: 'Academic', department: 'Administration', accessSummary: 'School-wide view like admin' },
];

export const SUPPORT_STAFF_DESIGNATIONS = [
  'Water Attendant',
  'Gardener',
  'Cleaner',
  'Housekeeping',
  'Helper',
  'Other',
] as const;

export function staffJobById(id: string): StaffJob {
  return STAFF_JOBS.find((job) => job.id === id) ?? STAFF_JOBS[0]!;
}

export interface StaffCreateForm {
  fullName: string;
  phone: string;
  email: string;
  jobId: string;
  supportDesignation: string;
  vehicleRoute: string;
  /** Picked from the Route / Bus dropdowns (numeric ids), when chosen. */
  routeId?: number | null;
  vehicleId?: number | null;
  monthlySalary: string;
  createLogin: boolean;
}

/**
 * Build the POST /employees/staff body. Throws a short English message the
 * form can show as-is. Login invite is created by the backend with the
 * job's fixed role (Bus Attendant -> mobile bus_attendant, Support Staff
 * -> mobile support_staff); the Route / Bus dropdowns send route_id/vehicle_id, and
 * typed vehicle/route text is matched to the school's bus/route as a
 * fallback; either way it is saved as the transport assignment.
 */
export function buildStaffCreateBody(form: StaffCreateForm): Record<string, unknown> {
  const fullName = form.fullName.trim();
  if (!fullName) throw new Error('Full name is required.');
  const job = staffJobById(form.jobId);
  const email = form.email.trim();
  if (form.createLogin && !email) {
    throw new Error('Email is required to create the login. Add email or turn off Create login.');
  }
  const body: Record<string, unknown> = {
    full_name: fullName,
    work: job.id,
    category: job.category,
    department: job.department,
    create_login: form.createLogin,
    login: { create: form.createLogin, ...(email ? { email } : {}) },
  };
  if (form.phone.trim()) body.phone = form.phone.trim();
  if (email) body.email = email;
  if (job.id === 'bus_attendant') body.designation = 'Bus Attendant';
  if (job.id === 'support_staff') {
    body.designation = (SUPPORT_STAFF_DESIGNATIONS as readonly string[]).includes(form.supportDesignation)
      ? form.supportDesignation
      : 'Helper';
  }
  if (job.needsVehicleRoute) {
    // Dropdown picks send exact ids; assigned_area text stays as the
    // fallback the backend matches when no id is sent.
    if (form.routeId) body.route_id = form.routeId;
    if (form.vehicleId) body.vehicle_id = form.vehicleId;
    if (form.vehicleRoute.trim()) body.assigned_area = form.vehicleRoute.trim();
  }
  const salary = Number(form.monthlySalary.trim());
  if (form.monthlySalary.trim() && Number.isFinite(salary) && salary > 0) {
    body.monthly_salary = salary;
  }
  return body;
}
