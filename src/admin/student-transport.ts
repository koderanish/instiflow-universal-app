import { isRecord, pickNumber, pickText, type AdminRecord } from './api';

/**
 * Student-side transport (Admin > Students > tap a student > Transport).
 * Backend contract:
 * - GET    /students/:id/transport
 *     { assigned, assignment: { route_id, route_name, bus_name, bus_number,
 *       driver_name, attendant_name, pickup_stop_id/name/time,
 *       drop_stop_id/name/time, seats_available } | null,
 *       options: { routes: [{ route_id, route_name, bus_name, bus_number,
 *       driver_name, attendant_name, seats_available, can_assign,
 *       blocked_reason, stops: [{ stop_id, name, time }] }] } }
 * - PUT    /students/:id/transport { route_id, pickup_stop_id, drop_stop_id }
 * - DELETE /students/:id/transport
 * Pure parsing/selection helpers live here so they are unit-tested without
 * rendering; the component only wires taps to these.
 */

export interface TransportStop {
  id: string;
  name: string;
  time: string;
}

export interface TransportRouteOption {
  routeId: string;
  routeName: string;
  busName: string;
  busNumber: string;
  driverName: string;
  attendantName: string;
  seatsAvailable: number | null;
  canAssign: boolean | null;
  blockedReason: string;
  stops: TransportStop[];
}

export interface TransportAssignment {
  routeId: string;
  routeName: string;
  busName: string;
  busNumber: string;
  driverName: string;
  attendantName: string;
  pickupStopId: string;
  pickupStopName: string;
  pickupTime: string;
  dropStopId: string;
  dropStopName: string;
  dropTime: string;
  seatsAvailable: number | null;
}

export interface StudentTransport {
  assigned: boolean;
  assignment: TransportAssignment | null;
  routes: TransportRouteOption[];
}

function text(record: AdminRecord, keys: readonly string[]): string {
  return pickText(record, keys) ?? '';
}

function parseStop(raw: unknown): TransportStop | null {
  if (!isRecord(raw)) return null;
  const id = text(raw, ['stop_id', 'id']);
  const name = text(raw, ['name', 'stop_name']);
  if (!id && !name) return null;
  return { id: id || name, name: name || id, time: text(raw, ['time', 'pickup_time']) };
}

function parseRoute(raw: unknown): TransportRouteOption | null {
  if (!isRecord(raw)) return null;
  const routeId = text(raw, ['route_id', 'id']);
  if (!routeId) return null;
  const stopsRaw = Array.isArray(raw.stops) ? raw.stops : [];
  return {
    routeId,
    routeName: text(raw, ['route_name', 'name']) || 'Route',
    busName: text(raw, ['bus_name', 'vehicle_name']),
    busNumber: text(raw, ['bus_number', 'vehicle_number']),
    driverName: text(raw, ['driver_name', 'driver']),
    attendantName: text(raw, ['attendant_name', 'attendant']),
    seatsAvailable: pickNumber(raw, ['seats_available', 'seatsAvailable']),
    canAssign: typeof raw.can_assign === 'boolean' ? raw.can_assign : null,
    blockedReason: text(raw, ['blocked_reason', 'blockedReason']),
    stops: stopsRaw
      .map(parseStop)
      .filter((stop): stop is TransportStop => stop !== null),
  };
}

function parseAssignment(raw: unknown): TransportAssignment | null {
  if (!isRecord(raw)) return null;
  const routeId = text(raw, ['route_id', 'id']);
  if (!routeId) return null;
  return {
    routeId,
    routeName: text(raw, ['route_name', 'name']) || 'Route',
    busName: text(raw, ['bus_name', 'vehicle_name']),
    busNumber: text(raw, ['bus_number', 'vehicle_number']),
    driverName: text(raw, ['driver_name', 'driver']),
    attendantName: text(raw, ['attendant_name', 'attendant']),
    pickupStopId: text(raw, ['pickup_stop_id']),
    pickupStopName: text(raw, ['pickup_stop_name', 'pickup_name']),
    pickupTime: text(raw, ['pickup_time', 'pickup_stop_time']),
    dropStopId: text(raw, ['drop_stop_id']),
    dropStopName: text(raw, ['drop_stop_name', 'drop_name']),
    dropTime: text(raw, ['drop_time', 'drop_stop_time']),
    seatsAvailable: pickNumber(raw, ['seats_available', 'seatsAvailable']),
  };
}

export function parseStudentTransport(payload: unknown): StudentTransport {
  // fetchObject already unwraps the envelope, but accept { data: {...} } too.
  const root =
    isRecord(payload) && isRecord(payload.data) && ('assigned' in payload.data || 'options' in payload.data)
      ? payload.data
      : isRecord(payload)
        ? payload
        : {};
  const assignment = parseAssignment(root.assignment);
  const options = isRecord(root.options) ? root.options : {};
  const routesRaw = Array.isArray(options.routes)
    ? options.routes
    : Array.isArray(root.routes)
      ? root.routes
      : [];
  return {
    assigned: root.assigned === true || assignment !== null,
    assignment,
    routes: routesRaw
      .map(parseRoute)
      .filter((route): route is TransportRouteOption => route !== null),
  };
}

/**
 * Why a route cannot be picked, or null when it can. Blocked (can_assign
 * false) always wins with the backend reason. A full bus (no seats left)
 * is disabled too — except the route this student already rides, where
 * re-saving a stop change must stay possible; the backend's can_assign
 * still blocks that route if it is truly not assignable.
 */
export function routeBlockedReason(
  route: TransportRouteOption,
  currentRouteId: string | null,
): string | null {
  if (route.canAssign === false) return route.blockedReason || 'Not available';
  if (
    route.seatsAvailable !== null &&
    route.seatsAvailable <= 0 &&
    route.routeId !== currentRouteId
  ) {
    return route.blockedReason || 'Bus full';
  }
  return null;
}

export function busLabel(busName: string, busNumber: string): string {
  return [busName, busNumber].filter(Boolean).join(' · ');
}

export function routeOptionLabel(route: TransportRouteOption): string {
  const parts = [route.routeName];
  const bus = busLabel(route.busName, route.busNumber);
  if (bus) parts.push(bus);
  if (route.seatsAvailable !== null) {
    parts.push(
      route.seatsAvailable <= 0
        ? 'No seats left'
        : `${route.seatsAvailable} seat${route.seatsAvailable === 1 ? '' : 's'} left`,
    );
  }
  return parts.join(' · ');
}

export function stopOptionLabel(stop: TransportStop): string {
  return stop.time ? `${stop.name} · ${stop.time}` : stop.name;
}

/** Current assignment as readable lines, or the not-assigned line. */
export function assignmentLines(transport: StudentTransport): string[] {
  const a = transport.assignment;
  if (!transport.assigned || !a) return ['Not assigned to any route.'];
  const lines = [`Route: ${a.routeName}`];
  const bus = busLabel(a.busName, a.busNumber);
  lines.push(`Bus: ${bus || 'Not set'}`);
  lines.push(`Driver: ${a.driverName || 'Not set'}`);
  lines.push(`Bus Attendant: ${a.attendantName || 'Not set'}`);
  lines.push(
    `Pickup: ${a.pickupStopName || 'Not set'}${a.pickupTime ? ` · ${a.pickupTime}` : ''}`,
  );
  lines.push(`Drop: ${a.dropStopName || 'Not set'}${a.dropTime ? ` · ${a.dropTime}` : ''}`);
  if (a.seatsAvailable !== null) lines.push(`Seats available: ${a.seatsAvailable}`);
  return lines;
}

export interface TransportSelection {
  routeId: string | null;
  pickupStopId: string | null;
  dropStopId: string | null;
}

/** Starting selection: the current assignment, drop defaulting to pickup. */
export function initialSelection(transport: StudentTransport): TransportSelection {
  const a = transport.assignment;
  if (!a) return { routeId: null, pickupStopId: null, dropStopId: null };
  return {
    routeId: a.routeId,
    pickupStopId: a.pickupStopId || null,
    dropStopId: a.dropStopId || a.pickupStopId || null,
  };
}

/**
 * Picking a route resets stops to that route's stops: keep the pickup when
 * it exists on the new route, else the first stop; drop follows pickup
 * unless the admin had already chosen a different drop on this route.
 */
export function selectRoute(
  selection: TransportSelection,
  route: TransportRouteOption,
): TransportSelection {
  const stopIds = route.stops.map((stop) => stop.id);
  const pickupStopId =
    selection.pickupStopId && stopIds.includes(selection.pickupStopId)
      ? selection.pickupStopId
      : (route.stops[0]?.id ?? null);
  const dropStopId =
    selection.dropStopId &&
    selection.dropStopId !== selection.pickupStopId &&
    stopIds.includes(selection.dropStopId)
      ? selection.dropStopId
      : pickupStopId;
  return { routeId: route.routeId, pickupStopId, dropStopId };
}

/** Picking a pickup stop moves drop with it while drop still follows pickup. */
export function selectPickup(
  selection: TransportSelection,
  pickupStopId: string,
): TransportSelection {
  const dropFollows =
    !selection.dropStopId || selection.dropStopId === selection.pickupStopId;
  return {
    ...selection,
    pickupStopId,
    dropStopId: dropFollows ? pickupStopId : selection.dropStopId,
  };
}

function idValue(id: string): string | number {
  return /^-?\d+$/.test(id) ? Number(id) : id;
}

/** PUT body, or a short English error the admin can act on. */
export function buildTransportBody(
  transport: StudentTransport,
  selection: TransportSelection,
): { route_id: string | number; pickup_stop_id: string | number; drop_stop_id: string | number } {
  if (!selection.routeId) throw new Error('Select a route first.');
  const route = transport.routes.find((entry) => entry.routeId === selection.routeId);
  if (!route) throw new Error('Select a route first.');
  const blocked = routeBlockedReason(route, transport.assignment?.routeId ?? null);
  if (blocked) throw new Error(`${route.routeName} cannot be selected: ${blocked}.`);
  if (route.stops.length === 0) {
    throw new Error(`${route.routeName} has no stops yet. Add stops in Transport > Routes first.`);
  }
  if (!selection.pickupStopId || !route.stops.some((stop) => stop.id === selection.pickupStopId)) {
    throw new Error('Select a pickup stop.');
  }
  const dropStopId = selection.dropStopId ?? selection.pickupStopId;
  if (!route.stops.some((stop) => stop.id === dropStopId)) {
    throw new Error('Select a drop stop.');
  }
  return {
    route_id: idValue(selection.routeId),
    pickup_stop_id: idValue(selection.pickupStopId),
    drop_stop_id: idValue(dropStopId),
  };
}
