import {
  advanceTrip,
  elapsedMinutes,
  haversineKm,
  parseTrip,
  sharingLabel,
  sharingState,
  toFix,
  type RawFix,
  type TripState,
} from './rules';

const fix = (lat: number, lng: number, over: Partial<RawFix['coords']> = {}, timestamp = 1_760_000_000_000): RawFix => ({
  coords: { latitude: lat, longitude: lng, heading: 90, speed: 10, accuracy: 8, ...over },
  timestamp,
});

const trip = (over: Partial<TripState> = {}): TripState => ({ routeId: 4, startedAt: '2026-10-06T01:00:00.000Z', distanceKm: 0, last: null, ...over });

describe('toFix', () => {
  it('converts m/s to km/h and keeps valid heading', () => {
    const out = toFix(4, fix(28.6, 77.2));
    expect(out).toMatchObject({ routeId: 4, lat: 28.6, lng: 77.2, heading: 90, speedKmh: 36, accuracyM: 8 });
  });

  it('drops the -1 the device sends for unknown speed and heading', () => {
    const out = toFix(4, fix(28.6, 77.2, { speed: -1, heading: -1 }));
    expect(out.speedKmh).toBeNull();
    expect(out.heading).toBeNull();
  });

  it('sends an ISO timestamp', () => {
    expect(toFix(4, fix(1, 1)).recordedAt).toBe(new Date(1_760_000_000_000).toISOString());
  });
});

describe('advanceTrip', () => {
  it('sets the first point without adding distance', () => {
    const next = advanceTrip(trip(), fix(28.6, 77.2));
    expect(next.distanceKm).toBe(0);
    expect(next.last).toEqual({ lat: 28.6, lng: 77.2 });
  });

  it('adds the distance between two clear fixes', () => {
    const a = advanceTrip(trip(), fix(28.6, 77.2));
    const b = advanceTrip(a, fix(28.61, 77.2));
    expect(b.distanceKm).toBeCloseTo(haversineKm({ lat: 28.6, lng: 77.2 }, { lat: 28.61, lng: 77.2 }), 5);
    expect(b.distanceKm).toBeGreaterThan(1);
  });

  it('ignores GPS jitter while parked', () => {
    const a = advanceTrip(trip(), fix(28.6, 77.2));
    expect(advanceTrip(a, fix(28.60002, 77.20002)).distanceKm).toBe(0);
  });

  it('adds no distance for fixes that are too vague', () => {
    const a = advanceTrip(trip(), fix(28.6, 77.2));
    const b = advanceTrip(a, fix(28.7, 77.2, { accuracy: 300 }, 1_760_000_060_000));
    expect(b.distanceKm).toBe(0);
    // The fix still proves GPS is alive.
    expect(b.lastFixAt).toBe(new Date(1_760_000_060_000).toISOString());
  });

  it('records the fix time on every fix, even parked jitter', () => {
    const a = advanceTrip(trip(), fix(28.6, 77.2));
    expect(a.lastFixAt).toBe(new Date(1_760_000_000_000).toISOString());
    const b = advanceTrip(a, fix(28.60002, 77.20002, {}, 1_760_000_030_000));
    expect(b.distanceKm).toBe(0);
    expect(b.lastFixAt).toBe(new Date(1_760_000_030_000).toISOString());
  });
});

describe('elapsedMinutes', () => {
  it('counts whole minutes since start', () => {
    expect(elapsedMinutes('2026-10-06T01:00:00.000Z', new Date('2026-10-06T01:42:30.000Z'))).toBe(42);
  });

  it('never goes negative', () => {
    expect(elapsedMinutes('2026-10-06T02:00:00.000Z', new Date('2026-10-06T01:00:00.000Z'))).toBe(0);
  });
});

describe('parseTrip', () => {
  it('round-trips a saved trip', () => {
    const t = trip({ distanceKm: 3.2, last: { lat: 1, lng: 2 }, lastFixAt: '2026-10-06T01:05:00.000Z' });
    expect(parseTrip(JSON.stringify(t))).toEqual(t);
    // Trips saved before lastFixAt existed still load.
    const old = trip({ distanceKm: 1, last: { lat: 1, lng: 2 } });
    expect(parseTrip(JSON.stringify(old))?.lastFixAt).toBeNull();
  });

  it('rejects garbage', () => {
    expect(parseTrip('nope')).toBeNull();
    expect(parseTrip(null)).toBeNull();
    expect(parseTrip('{"routeId":"x"}')).toBeNull();
  });
});

describe('sharingState', () => {
  const now = new Date('2026-10-06T01:10:00.000Z');

  it('is off with no trip and waiting before the first fix', () => {
    expect(sharingState(null, now)).toBe('off');
    expect(sharingState(trip(), now)).toBe('waiting');
    expect(sharingState(trip({ last: { lat: 1, lng: 2 }, lastFixAt: null }), now)).toBe('waiting');
  });

  it('is live on a fresh fix and stale when fixes go quiet', () => {
    const fresh = trip({ last: { lat: 1, lng: 2 }, lastFixAt: '2026-10-06T01:09:30.000Z' });
    expect(sharingState(fresh, now)).toBe('live');
    const quiet = trip({ last: { lat: 1, lng: 2 }, lastFixAt: '2026-10-06T01:05:00.000Z' });
    expect(sharingState(quiet, now)).toBe('stale');
  });

  it('never claims parents can see the bus unless live', () => {
    expect(sharingLabel('live')).toContain('Parents can see');
    expect(sharingLabel('waiting')).toContain('not shared yet');
    expect(sharingLabel('stale')).toContain('delayed');
    expect(sharingLabel('off')).toContain('off');
  });
});
