import {
  canDisplayAttendanceQr,
  displayCountdownSeconds,
  displayRefreshDue,
  extractScanToken,
  isExpiredQrError,
  locationFlagNote,
  parseDisplayQr,
  parseScanQrResult,
  scanResultCopy,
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
      canDisplayAttendanceQr({ roles: ['clerk'], effective_permissions: ['staff_attendance.manage'] }),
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
      }),
    ).toEqual({
      token: 'tok1',
      qrPayload: 'tok1',
      expiresAt: '2026-12-29T08:00:10.000Z',
      refreshAfterSeconds: 10,
      schoolName: 'Sunrise School',
      serverTime: '2026-12-29T08:00:00.000Z',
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
      attendance: { date: '2026-12-29', check_in: '2026-12-29T08:05:00', check_out: null, status: 'present', location_flag: 'ok', distance_meters: 20 },
    });
    expect(scanResultCopy(result, fmt)).toEqual({
      title: 'Checked in at 08:05',
      detail: 'Welcome',
      tone: 'good',
    });
  });

  it('maps check-out, duplicate and already_done', () => {
    const base = { date: '2026-12-29', check_in: '2026-12-29T08:05:00', check_out: '2026-12-29T15:10:00', status: 'present', location_flag: null, distance_meters: null };
    expect(scanResultCopy(parseScanQrResult({ action: 'check_out', attendance: base }), fmt).title).toBe(
      'Checked out at 15:10',
    );
    expect(scanResultCopy(parseScanQrResult({ action: 'duplicate', attendance: base }), fmt).title).toBe(
      'Already marked',
    );
    expect(scanResultCopy(parseScanQrResult({ action: 'already_done', attendance: base }), fmt).title).toBe(
      'Done for today',
    );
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
    const input = { expiresAt: null, fetchedAtMs, refreshAfterSeconds: 10, nowMs: fetchedAtMs + 9500 };
    expect(displayCountdownSeconds(input)).toBe(1);
    expect(displayRefreshDue({ ...input, nowMs: fetchedAtMs + 10_001 })).toBe(true);
  });
});
