/** POST /api/auth/login -> { user, token, refreshToken } */
export interface AuthUser {
  id: number;
  email: string;
  full_name: string;
  phone: string | null;
  roles: string[];
  effective_permissions?: unknown;
  permissions?: unknown;
  channel?: string | null;
  modules?: unknown;
  enabled_modules?: unknown;
  institution_id: number | null;
  employee?: { id?: number; designation?: string | null; department?: string | null } | null;
}

export interface TokenPair {
  token: string;
  refreshToken: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponse {
  user: AuthUser;
  token: string;
  refreshToken: string;
}
