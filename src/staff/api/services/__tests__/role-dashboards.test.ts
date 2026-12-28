import { parseQrToken, parseScanResult } from '../role-dashboards.service';

describe('staff QR parsing', () => {
  it('reads the opaque token from common shapes', () => {
    expect(parseQrToken({ token: 'abc' })).toBe('abc');
    expect(parseQrToken({ data: { qr_token: 'xyz' } })).toBe('xyz');
    expect(parseQrToken({})).toBeNull();
    expect(parseQrToken(null)).toBeNull();
  });

  it('detects duplicate scans', () => {
    expect(parseScanResult({ employee_name: 'Ramesh Gupta', status: 'checked_in' }).duplicate).toBe(false);
    expect(parseScanResult({ employee_name: 'Ramesh Gupta', already_marked: true }).duplicate).toBe(true);
    expect(parseScanResult({ status: 'already_checked_in' }).duplicate).toBe(true);
  });
});
