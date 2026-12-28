import {
  buildStaffCreateBody,
  STAFF_JOBS,
  SUPPORT_STAFF_DESIGNATIONS,
  type StaffCreateForm,
} from '../staff-jobs';

const base: StaffCreateForm = {
  fullName: 'Raju Kumar',
  phone: '9876543210',
  email: 'raju@example.com',
  jobId: 'bus_attendant',
  supportDesignation: 'Helper',
  vehicleRoute: 'Bus 3 · Route A',
  monthlySalary: '15000',
  createLogin: true,
};

describe('admin add staff jobs', () => {
  it('offers Bus Attendant and Support Staff like the Admin Panel', () => {
    const labels = STAFF_JOBS.map((job) => job.label);
    expect(labels).toContain('Bus Attendant');
    expect(labels).toContain('Support Staff');
    expect(SUPPORT_STAFF_DESIGNATIONS).toEqual([
      'Water Attendant', 'Gardener', 'Cleaner', 'Housekeeping', 'Helper', 'Other',
    ]);
  });

  it('bus attendant auto Transport, vehicle/route and login', () => {
    expect(buildStaffCreateBody(base)).toMatchObject({
      full_name: 'Raju Kumar',
      work: 'bus_attendant',
      category: 'Non-Academic',
      department: 'Transport',
      designation: 'Bus Attendant',
      assigned_area: 'Bus 3 · Route A',
      create_login: true,
      login: { create: true, email: 'raju@example.com' },
      monthly_salary: 15000,
    });
  });

  it('support staff sends designation and Duties job', () => {
    const body = buildStaffCreateBody({
      ...base, jobId: 'support_staff', supportDesignation: 'Gardener', vehicleRoute: 'Bus 3',
    });
    expect(body).toMatchObject({
      work: 'support_staff', department: 'Support', designation: 'Gardener',
    });
    expect(body.assigned_area).toBeUndefined();
  });

  it('login needs email, name is required', () => {
    expect(() => buildStaffCreateBody({ ...base, email: '' })).toThrow(/Email is required/);
    expect(() => buildStaffCreateBody({ ...base, fullName: ' ' })).toThrow(/Full name/);
    expect(buildStaffCreateBody({ ...base, email: '', createLogin: false }).create_login).toBe(false);
  });
});
