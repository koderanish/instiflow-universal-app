import { hasPermission as hasSharedPermission } from '@shared/auth/permissions';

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
  /** School theme colour (#RRGGBB) from Branding settings; backend always sends a valid one. */
  brand_color?: string | null;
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
  /** May be string[], {key,scope,effect}[] or an object map — see @shared/auth/permissions. */
  effective_permissions?: unknown;
  /** Central RBAC: { action_permissions, scopes, channel, enabled_modules }. */
  effective_access?: unknown;
  permissions?: unknown;
  /** 'mobile' | 'web' | 'both' style access channel, when the backend sends it. */
  channel?: string | null;
  modules?: unknown;
  enabled_modules?: unknown;
  module_entitlements?: unknown;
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
  /**
   * Ignored: a white-label build always sends its compiled school_code
   * (src/shared/config/school.ts). Kept so older callers still compile.
   */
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
  return hasSharedPermission(user, key);
}
