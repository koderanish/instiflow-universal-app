import {
  addStop,
  attendantForRoute,
  attendantOptions,
  buildStopsBody,
  buildStudentsBody,
  busOptions,
  changeStudentStop,
  driverOptions,
  mergeAttendantOptions,
  mergeStudents,
  moveStop,
  numericId,
  parseRouteDetail,
  removeStudent,
  routeOptions,
  setupOptionsAttendants,
  vehicleRouteText,
} from '../route-setup';
import { buildStaffCreateBody } from '../staff-jobs';

const detail = {
  data: {
    id: 'RTE-001',
    name: 'Route A',
    vehicleId: '3',
    vehicle: 'Bus 3',
    vehicleNo: 'DL1P 1234',
    driverId: 'DRV-002',
    driver: 'Ramesh Kumar',
    stopsList: [
      { id: '11', name: 'Gandhi Chowk', landmark: '', time: '07:10', students: 2 },
      { id: '12', name: 'School Gate', landmark: '', time: '—', students: 0 },
    ],
    students: [
      { id: '5', name: 'Aarav Singh', grade: 'Class 5', section: 'A', pickupStop: 'Gandhi Chowk' },
    ],
  },
};

describe('admin route setup parsing', () => {
  it('reads route detail with stops and students', () => {
    const route = parseRouteDetail(detail);
    expect(route).toMatchObject({
      id: 'RTE-001', name: 'Route A', vehicleId: '3', driverId: 'DRV-002',
      vehicleLabel: 'Bus 3', driverLabel: 'Ramesh Kumar',
    });
    expect(route.stops).toEqual([
      { id: '11', name: 'Gandhi Chowk', landmark: '', time: '07:10', students: 2 },
      { id: '12', name: 'School Gate', landmark: '', time: '', students: 0 },
    ]);
    expect(route.students[0]).toEqual({
      id: '5', name: 'Aarav Singh', classLabel: 'Class 5 A', stopName: 'Gandhi Chowk',
    });
  });

  it('reads attendant fields when backend sends them', () => {
    const route = parseRouteDetail({
      ...detail.data, attendant_id: 7, attendant_name: 'Sunita Devi',
    });
    expect(route.attendantEmployeeId).toBe('7');
    expect(route.attendantLabel).toBe('Sunita Devi');
  });

  it('numeric ids strip display prefixes', () => {
    expect(numericId('RTE-001')).toBe(1);
    expect(numericId('VH-2')).toBe(2);
    expect(numericId('DRV-003')).toBe(3);
    expect(numericId(4)).toBe(4);
    expect(numericId('Bus 3')).toBeNull();
    expect(numericId(null)).toBeNull();
  });
});

describe('admin route setup dropdown options', () => {
  it('bus, driver and route labels', () => {
    expect(busOptions([{ id: 'VH-003', name: 'Bus 3', number: 'DL1P 1234' }]))
      .toEqual([{ value: 'VH-003', label: 'Bus 3 · DL1P 1234' }]);
    expect(driverOptions([{ id: 'DRV-002', full_name: 'Ramesh Kumar' }]))
      .toEqual([{ value: 'DRV-002', label: 'Ramesh Kumar' }]);
    expect(routeOptions([{ id: 'RTE-001', name: 'Route A' }]))
      .toEqual([{ value: 'RTE-001', label: 'Route A' }]);
  });

  it('attendant dropdown only lists Bus Attendant staff', () => {
    expect(attendantOptions([
      { id: 7, first_name: 'Sunita', last_name: 'Devi', designation: 'Bus Attendant' },
      { id: 8, full_name: 'Meera Sharma', designation: 'Teacher' },
      { id: 9, full_name: 'Raju Kumar', designation: 'Driver' },
    ])).toEqual([{ value: '7', label: 'Sunita Devi' }]);
  });

  it('ramu shape: Bus Attendant in Staff appears in the dropdown', () => {
    // Live: ramu / Bus Attendant / Transport / Active / BUS ATTENDANT
    // badge in Staff, but Route Setup said no bus attendant found.
    const ramu = {
      id: 42, first_name: 'ramu', last_name: '',
      designation: 'Bus Attendant', work: 'bus_attendant',
      role: 'BUS_ATTENDANT', department: 'Transport', status: 'Active',
      badge: 'BUS ATTENDANT', role_codes: ['BUS_ATTENDANT'],
    };
    expect(attendantOptions([ramu])).toEqual([{ value: '42', label: 'ramu' }]);
    // Every existing variant on its own appears too.
    for (const row of [
      { id: 1, full_name: 'A', designation: ' Bus Attendant ', status: 'Active' },
      { id: 2, full_name: 'B', work: 'bus_attendant', status: 'Active' },
      { id: 3, full_name: 'C', role: 'BUS_ATTENDANT', status: 'Active' },
      { id: 4, full_name: 'D', designation: 'Support Staff', role_codes: ['bus_attendant'], status: 'Active' },
      { id: 5, full_name: 'E', designation: 'Non-Academic', badge: 'BUS ATTENDANT', department: 'Transport', status: 'Active' },
      { id: 6, full_name: 'F', designation: 'Bus Attendant (Transport)', status: 'active' },
    ]) expect(attendantOptions([row])).toHaveLength(1);
    // Never: water attendant, driver, transport department alone, left.
    for (const row of [
      { id: 7, full_name: 'G', designation: 'Water Attendant', status: 'Active' },
      { id: 8, full_name: 'H', designation: 'Driver', department: 'Transport', status: 'Active' },
      { id: 9, full_name: 'I', department: 'Transport', status: 'Active' },
      { id: 10, full_name: 'J', designation: 'Bus Attendant', status: 'Left' },
    ]) expect(attendantOptions([row])).toEqual([]);
  });

  it('setup-options attendants read by name and union with staff list', () => {
    const fromOptions = setupOptionsAttendants({
      data: {
        buses: [{ id: '3', name: 'Bus 3' }],
        attendants: [
          { employee_id: 42, name: 'ramu', designation: 'Bus Attendant', department: 'Transport', status: 'active' },
          { employee_id: 43, name: 'Sunita Devi', status: 'active' },
        ],
      },
    });
    expect(fromOptions).toEqual([
      { value: '42', label: 'ramu' },
      { value: '43', label: 'Sunita Devi' },
    ]);
    const merged = mergeAttendantOptions(fromOptions, attendantOptions([
      { id: 42, first_name: 'ramu', designation: 'Bus Attendant', status: 'Active' },
      { id: 44, full_name: 'Raju Kumar', work: 'bus_attendant', status: 'Active' },
    ]));
    expect(merged.map((o) => o.value)).toEqual(['44', '42', '43']);
  });

  it('current attendant comes from assignments for this route only', () => {
    const assignments = [
      { id: 21, employee_id: 7, route_id: 1, employee_name: 'Sunita Devi' },
      { id: 22, employee_id: 9, route_id: 2, employee_name: 'Other Person' },
    ];
    expect(attendantForRoute(assignments, 'RTE-001'))
      .toEqual({ assignmentId: '21', employeeId: '7', label: 'Sunita Devi' });
    expect(attendantForRoute(assignments, 'RTE-009')).toBeNull();
  });
});

describe('admin route stops and students', () => {
  const route = parseRouteDetail(detail);

  it('add, reorder and build stops body in order', () => {
    const added = addStop(route.stops, 'Market Road', '07:20');
    expect(added.map((s) => s.name)).toEqual(['Gandhi Chowk', 'School Gate', 'Market Road']);
    const moved = moveStop(added, 2, -1);
    expect(moved.map((s) => s.name)).toEqual(['Gandhi Chowk', 'Market Road', 'School Gate']);
    expect(moveStop(moved, 0, -1)).toEqual(moved);
    expect(buildStopsBody(moved)).toEqual({
      stopsList: [
        { name: 'Gandhi Chowk', time: '07:10' },
        { name: 'Market Road', time: '07:20' },
        { name: 'School Gate' },
      ],
    });
    expect(() => addStop(route.stops, 'gandhi chowk', '')).toThrow(/already a stop/);
    expect(() => addStop(route.stops, 'New Stop', '7.30')).toThrow(/07:30/);
  });

  it('add multiple students at a stop, change stop, remove', () => {
    const merged = mergeStudents(route.students, [
      { id: '6', name: 'Priya Sharma', classLabel: 'Class 4 B' },
      { id: '7', name: 'Kabir Singh', classLabel: 'Class 6 A' },
    ], 'School Gate');
    expect(merged.map((s) => `${s.name}@${s.stopName}`)).toEqual([
      'Aarav Singh@Gandhi Chowk', 'Kabir Singh@School Gate', 'Priya Sharma@School Gate',
    ]);
    expect(buildStudentsBody(merged)).toEqual({
      students: [
        { studentId: 5, pickupStop: 'Gandhi Chowk' },
        { studentId: 7, pickupStop: 'School Gate' },
        { studentId: 6, pickupStop: 'School Gate' },
      ],
    });
    expect(changeStudentStop(merged, '5', 'School Gate')[0]?.stopName).toBe('School Gate');
    expect(removeStudent(merged, '5').map((s) => s.id)).toEqual(['7', '6']);
    expect(() => mergeStudents(route.students, [], 'School Gate')).toThrow(/Select/);
    expect(() => mergeStudents(route.students, [{ id: '6', name: 'Priya Sharma', classLabel: '' }], ''))
      .toThrow(/Pick a stop/);
  });
});

describe('add staff bus attendant dropdown ids', () => {
  it('sends route_id and vehicle_id with assigned_area text', () => {
    const body = buildStaffCreateBody({
      fullName: 'Sunita Devi', phone: '9876543210', email: 'sunita@example.com',
      jobId: 'bus_attendant', supportDesignation: 'Helper',
      vehicleRoute: vehicleRouteText('Bus 3 · DL1P 1234', 'Route A'),
      routeId: numericId('RTE-001'), vehicleId: numericId('VH-003'),
      monthlySalary: '12000', createLogin: true,
    });
    expect(body).toMatchObject({
      work: 'bus_attendant', designation: 'Bus Attendant',
      route_id: 1, vehicle_id: 3,
      assigned_area: 'Bus 3 · DL1P 1234 · Route A',
    });
  });

  it('typed text fallback sends only assigned_area', () => {
    const body = buildStaffCreateBody({
      fullName: 'Sunita Devi', phone: '', email: '',
      jobId: 'bus_attendant', supportDesignation: 'Helper',
      vehicleRoute: 'Bus 3 · Route A', routeId: null, vehicleId: null,
      monthlySalary: '', createLogin: false,
    });
    expect(body.assigned_area).toBe('Bus 3 · Route A');
    expect(body.route_id).toBeUndefined();
    expect(body.vehicle_id).toBeUndefined();
  });
});
