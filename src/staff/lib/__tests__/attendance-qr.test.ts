import {
  canDisplayAttendanceQr,
  clampSchoolRadius,
  displayCountdownSeconds,
  displayRefreshDue,
  extractScanToken,
  geofenceErrorCode,
  isExpiredQrError,
  isSchoolLocationNotSetCode,
  resolveDisplayQrGate,
  schoolLocationSummary,
  locationFlagNote,
  parseDisplayQr,
  parseScanQrResult,
  parseSchoolLocation,
  scanGeofenceErrorCopy,
  scanResultCopy,
  stepSchoolRadius,
  validateSchoolLocationInput,
} from '../attendance-qr';

const fmt = (value: string | null) => (value ? value.slice(11, 16) : '');

describe('canDisplayAttendanceQr (fail closed)', () => {
  it('allows admin and principal roles', () => {
    expect(canDisplayAttendanceQr({ roles: ['admin'] })).toBe(true);
    expect(canDisplayAttendanceQr({ roles: ['principal'] })).toBe(true);
    expect(canDisplayAttendanceQr({ roles: ['custom_vice_principal'] })).toBe(true);
  });

  it('allows explicit display permission holders', () => {
    expect(
      canDisplayAttendanceQr({
        roles: ['clerk'],
        effective_permissions: ['staff_attendance.display_qr'],
      }),
    ).toBe(true);
    expect(
      canDisplayAttendanceQr({
        roles: ['clerk'],
        effective_permissions: ['staff_attendance.manage'],
      }),
    ).toBe(true);
  });

  it('never allows a plain teacher or staff member', () => {
    expect(canDisplayAttendanceQr({ roles: ['teacher'] })).toBe(false);
    expect(
      canDisplayAttendanceQr({ roles: ['teacher'], effective_permissions: ['attendance.view'] }),
    ).toBe(false);
    expect(canDisplayAttendanceQr({ roles: ['driver'] })).toBe(false);
    expect(canDisplayAttendanceQr(null)).toBe(false);
    expect(canDisplayAttendanceQr({})).toBe(false);
  });

  it('explicit deny wins over role and allow', () => {
    expect(
      canDisplayAttendanceQr({
        roles: ['principal'],
        effective_permissions: [{ key: 'staff_attendance.display_qr', effect: 'deny' }],
      }),
    ).toBe(false);
  });
});

describe('parseDisplayQr', () => {
  it('parses the contract shape', () => {
    expect(
      parseDisplayQr({
        token: 'tok1',
        qr_payload: 'tok1',
        expires_at: '2026-12-29T08:00:10.000Z',
        refresh_after_seconds: 10,
        school_name: 'Sunrise School',
        server_time: '2026-12-29T08:00:00.000Z',
        school_location_configured: false,
      }),
    ).toEqual({
      token: 'tok1',
      qrPayload: 'tok1',
      expiresAt: '2026-12-29T08:00:10.000Z',
      refreshAfterSeconds: 10,
      schoolName: 'Sunrise School',
      serverTime: '2026-12-29T08:00:00.000Z',
      schoolLocationConfigured: false,
    });
  });

  it('defaults refresh to 10s and rejects empty payloads', () => {
    expect(parseDisplayQr({ qr_payload: 'abc' })?.refreshAfterSeconds).toBe(10);
    expect(parseDisplayQr({})).toBeNull();
    expect(parseDisplayQr(null)).toBeNull();
  });
});

describe('extractScanToken', () => {
  it('handles raw, JSON and URL payloads', () => {
    expect(extractScanToken('  tok9 ')).toBe('tok9');
    expect(extractScanToken('{"token":"tok9"}')).toBe('tok9');
    expect(extractScanToken('https://x.test/scan?token=tok%209')).toBe('tok 9');
    expect(extractScanToken('')).toBe('');
  });
});

describe('scan result mapping', () => {
  it('maps check-in with time', () => {
    const result = parseScanQrResult({
      action: 'check_in',
      message: 'Welcome',
      attendance: {
        date: '2026-12-29',
        check_in: '2026-12-29T08:05:00',
        check_out: null,
        status: 'present',
        location_flag: 'ok',
        distance_meters: 20,
      },
    });
    expect(scanResultCopy(result, fmt)).toEqual({
      title: 'Checked in at 08:05',
      detail: 'Welcome',
      tone: 'good',
    });
  });

  it('maps check-out, duplicate and already_done', () => {
    const base = {
      date: '2026-12-29',
      check_in: '2026-12-29T08:05:00',
      check_out: '2026-12-29T15:10:00',
      status: 'present',
      location_flag: null,
      distance_meters: null,
    };
    expect(
      scanResultCopy(parseScanQrResult({ action: 'check_out', attendance: base }), fmt).title,
    ).toBe('Checked out at 15:10');
    expect(
      scanResultCopy(parseScanQrResult({ action: 'duplicate', attendance: base }), fmt).title,
    ).toBe('Already marked');
    expect(
      scanResultCopy(parseScanQrResult({ action: 'already_done', attendance: base }), fmt).title,
    ).toBe('Done for today');
    // Unknown action fails safe, never as a fresh check-in.
    expect(parseScanQrResult({ action: 'weird' }).action).toBe('duplicate');
  });

  it('shows location flag in plain words', () => {
    expect(locationFlagNote('ok', 10)).toBeNull();
    expect(locationFlagNote('outside', 450)).toContain('outside school');
    expect(locationFlagNote('outside', 450)).toContain('450 m');
    expect(locationFlagNote('denied')).toContain('not shared');
  });

  it('detects expired QR errors', () => {
    expect(isExpiredQrError(400, 'QR expired, scan again')).toBe(true);
    expect(isExpiredQrError(410, null)).toBe(true);
    expect(isExpiredQrError(403, 'No access')).toBe(false);
  });
});

describe('display countdown / refresh', () => {
  const fetchedAtMs = Date.parse('2026-12-29T08:00:00.000Z');

  it('counts down from expires_at', () => {
    const input = {
      expiresAt: '2026-12-29T08:00:10.000Z',
      fetchedAtMs,
      refreshAfterSeconds: 10,
      nowMs: fetchedAtMs + 4000,
    };
    expect(displayCountdownSeconds(input)).toBe(6);
    expect(displayRefreshDue(input)).toBe(false);
    expect(displayRefreshDue({ ...input, nowMs: fetchedAtMs + 10_000 })).toBe(true);
  });

  it('counts down from fetch time without expires_at', () => {
    const input = {
      expiresAt: null,
      fetchedAtMs,
      refreshAfterSeconds: 10,
      nowMs: fetchedAtMs + 9500,
    };
    expect(displayCountdownSeconds(input)).toBe(1);
    expect(displayRefreshDue({ ...input, nowMs: fetchedAtMs + 10_001 })).toBe(true);
  });
});

describe('school location (hard geofence)', () => {
  it('parses the contract shape and defaults radius to 200 m', () => {
    expect(
      parseSchoolLocation({
        latitude: 25.5941,
        longitude: 85.1376,
        radius_meters: 300,
        configured: true,
      }),
    ).toEqual({ latitude: 25.5941, longitude: 85.1376, radiusMeters: 300, configured: true });
    expect(parseSchoolLocation({ configured: false })).toEqual({
      latitude: null,
      longitude: null,
      radiusMeters: 200,
      configured: false,
    });
    expect(parseSchoolLocation(null).configured).toBe(false);
    // Configured without a usable point is never trusted.
    expect(parseSchoolLocation({ configured: true, latitude: 999, longitude: 0 }).configured).toBe(
      false,
    );
  });

  it('clamps and steps radius within 50-2000 m', () => {
    expect(clampSchoolRadius(10)).toBe(50);
    expect(clampSchoolRadius(5000)).toBe(2000);
    expect(stepSchoolRadius(200, 1)).toBe(250);
    expect(stepSchoolRadius(50, -1)).toBe(50);
    expect(stepSchoolRadius(2000, 1)).toBe(2000);
  });

  it('validates the setup form', () => {
    expect(
      validateSchoolLocationInput({ latitude: '25.5941', longitude: '85.1376', radiusMeters: 200 }),
    ).toEqual({ ok: true, latitude: 25.5941, longitude: 85.1376, radiusMeters: 200 });
    expect(validateSchoolLocationInput({ latitude: '', longitude: '', radiusMeters: 200 }).ok).toBe(
      false,
    );
    expect(
      validateSchoolLocationInput({ latitude: '91', longitude: '85', radiusMeters: 200 }).ok,
    ).toBe(false);
    expect(
      validateSchoolLocationInput({ latitude: '25', longitude: '85', radiusMeters: 20 }).ok,
    ).toBe(false);
  });

  it('maps geofence scan blocks to plain words with distance', () => {
    expect(geofenceErrorCode('OUTSIDE_SCHOOL_LOCATION', null)).toBe('OUTSIDE_SCHOOL_LOCATION');
    expect(geofenceErrorCode(null, 'error: LOCATION_REQUIRED')).toBe('LOCATION_REQUIRED');
    expect(geofenceErrorCode('FORBIDDEN', 'No access')).toBeNull();
    expect(scanGeofenceErrorCopy('OUTSIDE_SCHOOL_LOCATION', null, 842.4)).toBe(
      'You are outside school location (about 842 m away). Attendance not marked.',
    );
    expect(scanGeofenceErrorCopy('LOCATION_REQUIRED', null)).toContain('allow location');
    expect(scanGeofenceErrorCopy('SCHOOL_LOCATION_NOT_SET', null)).toContain(
      'Ask Admin or Principal to set school location',
    );
    expect(scanGeofenceErrorCopy(null, 'QR expired')).toBeNull();
  });
});

describe('display QR gate (school location first)', () => {
  it('unset location shows setup, never the QR', () => {
    expect(resolveDisplayQrGate({ locationConfigured: false })).toBe('setup');
    expect(
      resolveDisplayQrGate({ locationConfigured: true, qrSchoolLocationConfigured: false }),
    ).toBe('setup');
  });

  it('set location shows the QR', () => {
    expect(resolveDisplayQrGate({ locationConfigured: true })).toBe('show_qr');
    expect(
      resolveDisplayQrGate({ locationConfigured: true, qrSchoolLocationConfigured: true }),
    ).toBe('show_qr');
    expect(
      resolveDisplayQrGate({ locationConfigured: true, qrSchoolLocationConfigured: null }),
    ).toBe('show_qr');
  });

  it('SCHOOL_LOCATION_NOT_SET error shows setup, even if location looked set', () => {
    expect(
      resolveDisplayQrGate({
        locationConfigured: true,
        backendCode: 'SCHOOL_LOCATION_NOT_SET',
      }),
    ).toBe('setup');
    expect(
      resolveDisplayQrGate({
        locationConfigured: null,
        errorMessage: 'error: SCHOOL_LOCATION_NOT_SET',
      }),
    ).toBe('setup');
    expect(isSchoolLocationNotSetCode('SCHOOL_LOCATION_NOT_SET', null)).toBe(true);
    expect(isSchoolLocationNotSetCode(null, 'School location is not set yet')).toBe(false);
    expect(isSchoolLocationNotSetCode('OUTSIDE_SCHOOL_LOCATION', null)).toBe(false);
  });

  it('unknown location state is still checking, never a QR', () => {
    expect(resolveDisplayQrGate({ locationConfigured: null })).toBe('checking');
    expect(resolveDisplayQrGate({ locationConfigured: undefined })).toBe('checking');
  });

  it('summarises the saved location under the QR', () => {
    expect(
      schoolLocationSummary({
        latitude: 25.5941,
        longitude: 85.1376,
        radiusMeters: 200,
        configured: true,
      }),
    ).toBe('25.594100, 85.137600 · within 200 m');
    expect(
      schoolLocationSummary({
        latitude: null,
        longitude: null,
        radiusMeters: 200,
        configured: false,
      }),
    ).toBeNull();
    expect(schoolLocationSummary(null)).toBeNull();
  });
});
