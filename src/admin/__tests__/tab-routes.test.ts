import { adminActiveTabName, ADMIN_TAB_NAMES } from '../tab-routes';

describe('adminActiveTabName (gliding pill tab bar)', () => {
  it('keeps the four Admin tabs in bar order', () => {
    expect(ADMIN_TAB_NAMES).toEqual(['index', 'students', 'finance', 'more']);
  });

  it('finds the four tabs from plain Admin paths', () => {
    expect(adminActiveTabName('/admin')).toBe('index');
    expect(adminActiveTabName('/admin/students')).toBe('students');
    expect(adminActiveTabName('/admin/finance')).toBe('finance');
    expect(adminActiveTabName('/admin/more')).toBe('more');
  });

  it('strips Expo Router groups from real pathnames', () => {
    expect(adminActiveTabName('/admin/(app)/(tabs)')).toBe('index');
    expect(adminActiveTabName('/admin/(app)/(tabs)/students')).toBe('students');
    expect(adminActiveTabName('/admin/(app)/(tabs)/finance')).toBe('finance');
    expect(adminActiveTabName('/admin/(app)/(tabs)/more')).toBe('more');
  });

  it('returns null outside the tabs', () => {
    expect(adminActiveTabName('/admin/admission')).toBeNull();
    expect(adminActiveTabName('/admin/module/staff')).toBeNull();
  });
});
