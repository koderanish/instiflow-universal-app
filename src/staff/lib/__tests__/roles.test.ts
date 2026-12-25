import { canUseStaffApp, isDriver, roleLabel } from '../roles';
import type { AuthUser } from '@staff/types/auth';

const makeUser = (roles: string[]): AuthUser => ({
  id: 1,
  email: 'staff@school.edu',
  full_name: 'Test Staff',
  phone: null,
  roles,
  institution_id: 35,
});

describe('staff role helpers', () => {
  it('identifies bus drivers and formats their label', () => {
    const driver = makeUser(['driver']);
    expect(isDriver(driver)).toBe(true);
    expect(canUseStaffApp(driver)).toBe(true);
    expect(roleLabel(driver)).toBe('Bus driver');
  });

  it('blocks parent-only and student-only accounts from staff app', () => {
    expect(canUseStaffApp(makeUser(['parent']))).toBe(false);
    expect(canUseStaffApp(makeUser(['student']))).toBe(false);
    expect(canUseStaffApp(makeUser(['parent', 'student']))).toBe(false);
    expect(canUseStaffApp(makeUser([]))).toBe(false);
    expect(canUseStaffApp(null)).toBe(false);
  });

  it('allows non-parent/student staff roles and formats custom role names', () => {
    const agent = makeUser(['custom_support_agent']);
    expect(isDriver(agent)).toBe(false);
    expect(canUseStaffApp(agent)).toBe(true);
    expect(roleLabel(agent)).toBe('Support agent');
  });
});
