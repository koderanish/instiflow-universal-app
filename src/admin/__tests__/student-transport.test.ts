import {
  assignmentLines,
  buildTransportBody,
  initialSelection,
  parseStudentTransport,
  routeBlockedReason,
  routeOptionLabel,
  selectPickup,
  selectRoute,
} from '../student-transport';

const payload = {
  assigned: true,
  assignment: {
    route_id: 1,
    route_name: 'Route A',
    bus_name: 'Bus 3',
    bus_number: 'DL1P 1234',
    driver_name: 'Ramesh Kumar',
    attendant_name: 'Sunita Devi',
    pickup_stop_id: 11,
    pickup_stop_name: 'Gandhi Chowk',
    pickup_stop_time: '07:10',
    drop_stop_id: 11,
    drop_stop_name: 'Gandhi Chowk',
    drop_stop_time: '14:20',
    seats_available: 0,
  },
  options: {
    routes: [
      {
        route_id: 1,
        route_name: 'Route A',
        bus_name: 'Bus 3',
        bus_number: 'DL1P 1234',
        driver_name: 'Ramesh Kumar',
        attendant_name: 'Sunita Devi',
        seats_available: 0,
        can_assign: true,
        blocked_reason: null,
        stops: [
          { stop_id: 11, name: 'Gandhi Chowk', time: '07:10' },
          { stop_id: 12, name: 'School Gate', time: '07:30' },
        ],
      },
      {
        route_id: 2,
        route_name: 'Route B',
        bus_name: 'Bus 5',
        bus_number: 'DL1P 5678',
        driver_name: 'Mohan Lal',
        attendant_name: '',
        seats_available: 0,
        can_assign: false,
        blocked_reason: 'Bus full',
        stops: [{ stop_id: 21, name: 'Station Road', time: '07:05' }],
      },
      {
        route_id: 3,
        route_name: 'Route C',
        bus_name: '',
        bus_number: '',
        driver_name: '',
        attendant_name: '',
        seats_available: 4,
        can_assign: false,
        blocked_reason: 'No bus assigned to this route',
        stops: [],
      },
      {
        route_id: 4,
        route_name: 'Route D',
        bus_name: 'Bus 7',
        bus_number: 'DL1P 9012',
        driver_name: 'Kiran Pal',
        attendant_name: 'Geeta Rani',
        seats_available: 6,
        can_assign: true,
        blocked_reason: null,
        stops: [
          { stop_id: 41, name: 'Lake View', time: '07:00' },
          { stop_id: 42, name: 'Hill Road', time: '07:15' },
        ],
      },
    ],
  },
};

describe('student transport parsing', () => {
  it('reads assignment and route options from the contract payload', () => {
    const transport = parseStudentTransport(payload);
    expect(transport.assigned).toBe(true);
    expect(transport.assignment).toMatchObject({
      routeId: '1',
      routeName: 'Route A',
      busName: 'Bus 3',
      driverName: 'Ramesh Kumar',
      attendantName: 'Sunita Devi',
      pickupStopId: '11',
      pickupStopName: 'Gandhi Chowk',
      pickupTime: '07:10',
      dropStopId: '11',
    });
    expect(transport.routes).toHaveLength(4);
    expect(transport.routes[3]?.stops).toEqual([
      { id: '41', name: 'Lake View', time: '07:00' },
      { id: '42', name: 'Hill Road', time: '07:15' },
    ]);
  });

  it('accepts the { data } envelope and the not-assigned shape', () => {
    const transport = parseStudentTransport({
      data: { assigned: false, assignment: null, options: { routes: [] } },
    });
    expect(transport).toEqual({ assigned: false, assignment: null, routes: [] });
    expect(assignmentLines(transport)).toEqual(['Not assigned to any route.']);
    expect(initialSelection(transport)).toEqual({
      routeId: null,
      pickupStopId: null,
      dropStopId: null,
    });
  });

  it('shows current route, bus, driver, attendant, pickup and drop', () => {
    expect(assignmentLines(parseStudentTransport(payload))).toEqual([
      'Route: Route A',
      'Bus: Bus 3 · DL1P 1234',
      'Driver: Ramesh Kumar',
      'Bus Attendant: Sunita Devi',
      'Pickup: Gandhi Chowk · 07:10',
      'Drop: Gandhi Chowk · 14:20',
      'Seats available: 0',
    ]);
  });
});

describe('student transport route blocking', () => {
  const transport = parseStudentTransport(payload);
  const byId = (id: string) => transport.routes.find((route) => route.routeId === id)!;

  it('disables blocked and full routes with the backend reason', () => {
    expect(routeBlockedReason(byId('2'), '1')).toBe('Bus full');
    expect(routeBlockedReason(byId('3'), '1')).toBe('No bus assigned to this route');
  });

  it('keeps the current full route selectable for a stop change', () => {
    expect(routeBlockedReason(byId('1'), '1')).toBeNull();
    // The same route is full for a student who does not ride it yet.
    expect(routeBlockedReason(byId('1'), null)).toBe('Bus full');
    expect(routeBlockedReason(byId('4'), '1')).toBeNull();
  });

  it('labels routes with bus and seats left', () => {
    expect(routeOptionLabel(byId('4'))).toBe('Route D · Bus 7 · DL1P 9012 · 6 seats left');
    expect(routeOptionLabel(byId('2'))).toBe('Route B · Bus 5 · DL1P 5678 · No seats left');
  });
});

describe('student transport selection', () => {
  const transport = parseStudentTransport(payload);
  const routeD = transport.routes.find((route) => route.routeId === '4')!;

  it('starts from the assignment with drop defaulting to pickup', () => {
    expect(initialSelection(transport)).toEqual({
      routeId: '1',
      pickupStopId: '11',
      dropStopId: '11',
    });
  });

  it('picking a route defaults pickup to its first stop and drop to pickup', () => {
    expect(selectRoute(initialSelection(transport), routeD)).toEqual({
      routeId: '4',
      pickupStopId: '41',
      dropStopId: '41',
    });
  });

  it('pickup moves drop while drop follows, but not after a manual drop', () => {
    const following = { routeId: '4', pickupStopId: '41', dropStopId: '41' };
    expect(selectPickup(following, '42')).toEqual({
      routeId: '4',
      pickupStopId: '42',
      dropStopId: '42',
    });
    const manual = { routeId: '4', pickupStopId: '41', dropStopId: '42' };
    expect(selectPickup(manual, '42')).toEqual({
      routeId: '4',
      pickupStopId: '42',
      dropStopId: '42',
    });
    const manualOther = { routeId: '4', pickupStopId: '42', dropStopId: '41' };
    expect(selectPickup(manualOther, '41').dropStopId).toBe('41');
  });

  it('builds the PUT body with numeric ids', () => {
    expect(
      buildTransportBody(transport, { routeId: '4', pickupStopId: '41', dropStopId: '42' }),
    ).toEqual({ route_id: 4, pickup_stop_id: 41, drop_stop_id: 42 });
    // Drop omitted defaults to the pickup stop.
    expect(
      buildTransportBody(transport, { routeId: '4', pickupStopId: '41', dropStopId: null }),
    ).toEqual({ route_id: 4, pickup_stop_id: 41, drop_stop_id: 41 });
    // Re-saving the current route (stop change) is allowed even when full.
    expect(
      buildTransportBody(transport, { routeId: '1', pickupStopId: '12', dropStopId: '12' }),
    ).toEqual({ route_id: 1, pickup_stop_id: 12, drop_stop_id: 12 });
  });

  it('rejects missing, blocked, full and stopless selections clearly', () => {
    expect(() =>
      buildTransportBody(transport, { routeId: null, pickupStopId: null, dropStopId: null }),
    ).toThrow('Select a route first.');
    expect(() =>
      buildTransportBody(transport, { routeId: '2', pickupStopId: '21', dropStopId: '21' }),
    ).toThrow('Route B cannot be selected: Bus full.');
    expect(() =>
      buildTransportBody(transport, { routeId: '3', pickupStopId: null, dropStopId: null }),
    ).toThrow('Route C cannot be selected: No bus assigned to this route.');
    expect(() =>
      buildTransportBody(transport, { routeId: '4', pickupStopId: '99', dropStopId: '99' }),
    ).toThrow('Select a pickup stop.');
  });
});
