import { mapMyRoute, mapTripStart } from '../staff.service';

describe('mapMyRoute (backend contract 24edb8e)', () => {
  it('maps the snake_case assigned-route payload', () => {
    const route = mapMyRoute({
      route_id: 7,
      route_name: 'Koilwar-Bahiyara',
      vehicle_id: 3,
      vehicle_name: 'BUS-1',
      driver_id: 11,
      driver_name: 'Dinesh Kumar',
      student_count: 0,
      stops: [
        { id: 1, stop_name: 'Koilwar Chowk', stop_order: 1, latitude: 25.6, longitude: 84.8, status: 'upcoming' },
        { stop_id: 2, name: 'Bahiyara', order: 2, lat: null, lng: null, status: 'arrived' },
      ],
      trip: null,
      gps_status: 'no_active_trip',
      location: null,
    });
    expect(route).toMatchObject({
      routeId: 7,
      name: 'Koilwar-Bahiyara',
      vehicle: 'BUS-1',
      vehicleId: 3,
      driverName: 'Dinesh Kumar',
      students: 0,
      trip: null,
      gpsStatus: 'no_active_trip',
      location: null,
    });
    expect(route?.stops).toHaveLength(2);
    expect(route?.stops?.[0]).toMatchObject({ id: 1, name: 'Koilwar Chowk', lat: 25.6, lng: 84.8 });
    expect(route?.stops?.[1]?.status).toBe('arrived');
  });

  it('maps an active trip with live GPS', () => {
    const route = mapMyRoute({
      route_id: '7',
      route_name: 'Koilwar-Bahiyara',
      bus_id: 3,
      vehicle_no: 'BUS-1',
      student_count: 12,
      stops: [],
      trip: { id: 99, route_id: 7, started_at: '2026-12-29T02:00:00.000Z', status: 'active' },
      gps_status: 'live',
      location: { lat: 25.61, lng: 84.81, recorded_at: '2026-12-29T02:05:00.000Z' },
    });
    expect(route?.trip).toMatchObject({ id: 99, startedAt: '2026-12-29T02:00:00.000Z' });
    expect(route?.gpsStatus).toBe('live');
    expect(route?.location).toMatchObject({ lat: 25.61, lng: 84.81 });
    expect(route?.vehicle).toBe('BUS-1');
  });

  it('never invents live GPS', () => {
    const base = { route_id: 7, route_name: 'R', student_count: 0, stops: [] };
    expect(mapMyRoute({ ...base, trip: { id: 1 }, gps_status: 'bogus', location: null })?.gpsStatus).toBe('no_location');
    expect(mapMyRoute({ ...base, trip: null, location: null })?.gpsStatus).toBe('no_active_trip');
    expect(mapMyRoute(null)).toBeUndefined();
    expect(mapMyRoute({ route_name: 'No id' })).toBeUndefined();
  });
});

describe('mapTripStart', () => {
  it('reads duplicate starts honestly', () => {
    expect(mapTripStart({ duplicate: true, trip: { id: 5, started_at: '2026-12-29T02:00:00.000Z' } })).toEqual({
      duplicate: true,
      trip: { id: 5, routeId: null, startedAt: '2026-12-29T02:00:00.000Z', status: null },
    });
    expect(mapTripStart(null)).toEqual({ trip: null, duplicate: false });
  });
});
