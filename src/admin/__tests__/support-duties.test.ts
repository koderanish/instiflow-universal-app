import {
  buildAssignDutyBody,
  dutyStatusLabel,
  supportStaffOptions,
  todayDutyRows,
} from '../support-duties';

describe('supportStaffOptions', () => {
  it('picks support staff by designation or role, never driver/attendant/teacher', () => {
    const options = supportStaffOptions([
      { id: 1, full_name: 'Raju Kumar', designation: 'Cleaner', department: 'Support', status: 'Active' },
      { id: 2, full_name: 'Sunita Devi', designation: 'Water Attendant', status: 'Active' },
      { id: 3, full_name: 'Mohan Lal', designation: 'Mali', status: 'Active' },
      { id: 4, full_name: 'ramu', designation: 'Bus Attendant', department: 'Transport', status: 'Active', role_codes: ['bus_attendant'] },
      { id: 5, full_name: 'vikash', designation: 'Driver', status: 'Active' },
      { id: 6, full_name: 'Meera Sharma', designation: 'Teacher', status: 'Active' },
      { id: 7, full_name: 'Old Helper', designation: 'Helper', status: 'Left' },
      { id: 8, full_name: 'Geeta Rani', designation: 'Housekeeping', role_codes: ['support_staff'], status: 'Active' },
      { id: 8, full_name: 'Geeta Rani', designation: 'Housekeeping', status: 'Active' },
      { id: 9, full_name: 'Office Clerk', designation: 'Clerk', department: 'Support', status: 'Active' },
    ]);
    expect(options.map((option) => option.label)).toEqual([
      'Geeta Rani · Housekeeping',
      'Mohan Lal · Gardener',
      'Raju Kumar · Cleaner',
      'Sunita Devi · Water Attendant',
    ]);
  });
});

describe('supportStaffOptions candidates shape', () => {
  it('keeps backend-filtered candidates, Other designation and no-login label', () => {
    const options = supportStaffOptions([
      { id: 11, employee_id: 11, name: 'Sunita Devi', designation: 'Other', has_login: true, has_support_login: true, status: 'Active' },
      { id: 12, employee_id: 12, name: 'Mohan Lal', designation: 'Gardener', has_login: false, has_support_login: false, status: 'Active' },
    ]);
    expect(options.map((o) => o.label)).toEqual([
      'Mohan Lal · Gardener · No app login yet',
      'Sunita Devi · Other',
    ]);
  });
});

describe('buildAssignDutyBody', () => {
  const form = {
    title: 'Clean Class 5 corridor',
    staffId: '1',
    location: 'Class 5 corridor',
    date: '2026-12-29',
    time: '07:30',
    instructions: 'Mop and empty both dustbins.',
    priority: 'high' as const,
    photoRequired: true,
  };

  it('builds the assign body with a numeric employee id', () => {
    expect(buildAssignDutyBody(form, 'admin-app-1')).toEqual({
      title: 'Clean Class 5 corridor',
      employee_id: 1,
      task_date: '2026-12-29',
      client_mutation_id: 'admin-app-1',
      priority: 'high',
      photo_required: true,
      location: 'Class 5 corridor',
      start_time: '07:30',
      instructions: 'Mop and empty both dustbins.',
    });
  });

  it('rejects missing staff, bad date and bad time in short English', () => {
    expect(() => buildAssignDutyBody({ ...form, staffId: null })).toThrow('Pick the staff member');
    expect(() => buildAssignDutyBody({ ...form, date: '29-12-2026' })).toThrow('Date must be like');
    expect(() => buildAssignDutyBody({ ...form, date: '2026-02-31' })).toThrow('Date must be like');
    expect(() => buildAssignDutyBody({ ...form, time: '25:70' })).toThrow('Time must be like');
    expect(() => buildAssignDutyBody({ ...form, title: '  ' })).toThrow('Duty name is required');
  });
});

describe('todayDutyRows', () => {
  it('keeps today and undated, open work first, plain status words', () => {
    const rows = todayDutyRows(
      [
        { id: 1, title: 'Fill drinking water', task_date: '2026-12-29', status: 'COMPLETED' },
        { id: 2, title: 'Clean washrooms', task_date: '2026-12-28', status: 'PENDING' },
        { id: 3, title: 'Water the plants', task_date: '2026-12-29', status: 'BLOCKED' },
        { id: 4, title: 'Help in office', status: 'IN_PROGRESS' },
      ],
      '2026-12-29',
    );
    expect(rows.map((row) => row.id)).toEqual([3, 4, 1]);
    expect(dutyStatusLabel('IN_PROGRESS')).toBe('Doing now');
    expect(dutyStatusLabel('PENDING')).toBe('To do');
    expect(dutyStatusLabel('BLOCKED')).toBe('Problem');
  });
});
