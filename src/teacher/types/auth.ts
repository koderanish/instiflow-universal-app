/**
 * Authentication wire types.
 *
 * These mirror the real contract of the InstiFlow backend:
 * - POST /api/auth/login  -> { success, data: { user, token, refreshToken } }
 * - POST /api/auth/refresh -> { success, data: { token, refreshToken } }
 * - GET  /api/auth/me      -> { success, data: user }
 *
 * Role codes are open-ended on the backend (`teacher`, `admin`, `super_admin`,
 * plus institution-defined custom roles), so they are typed as strings.
 */

export interface InstitutionSummary {
  id: number;
  name: string;
  code: string;
  email: string | null;
  phone: string | null;
  logo_url: string | null;
  website: string | null;
  status: string;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  pincode: string | null;
}

export interface EmployeeSummary {
  id: number;
  employee_code: string | null;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
  designation: string | null;
  phone: string | null;
  email: string | null;
}

export interface TeacherSummary {
  id: number;
  employee_code: string | null;
  status: string;
}

export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  phone: string | null;
  avatar_url?: string | null;
  must_change_password?: boolean;
  roles: string[];
  effective_permissions?: string[];
  institution_id: number | null;
  institution: InstitutionSummary | null;
  employee: EmployeeSummary | null;
  teacher: TeacherSummary | null;
}

export interface TokenPair {
  token: string;
  refreshToken: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
  /** Optional school code used to disambiguate the institution. */
  schoolCode?: string;
}

export interface LoginResponse {
  user: AuthUser;
  token: string;
  refreshToken: string;
}

/** Role required to use the Teacher app. Authorization itself is enforced by the backend. */
export const TEACHER_ROLE = 'teacher';

export function hasTeacherRole(user: AuthUser | null): boolean {
  return user?.roles.includes(TEACHER_ROLE) ?? false;
}

export function hasPermission(user: AuthUser | null | undefined, key: string): boolean {
  if (!user) return false;
  if (user.roles?.includes('admin') || user.roles?.includes('super_admin')) return true;
  const perms = user.effective_permissions ?? [];
  return perms.includes('*') || perms.includes(key);
}
