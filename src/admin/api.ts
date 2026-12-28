import { ApiError } from '@teacher/api/client';
import { apiClient } from '@teacher/api/services';
import { toUserFacingError } from '@teacher/utils/errors';

/**
 * Admin API layer. Reuses the shared authenticated client (same token,
 * refresh and backend as Teacher/Parent/Staff) — one login, every role.
 * Responses arrive envelope-unwrapped; list payloads still vary by module
 * (bare array, {rows}, {items}, {data:[...]}), so rows are extracted here once.
 */

export type AdminRecord = Record<string, unknown>;

export function extractRows(payload: unknown): AdminRecord[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  for (const key of ['rows', 'items', 'results', 'records', 'list', 'pendingDues', 'pending_dues', 'recentActivity']) {
    const value = payload[key];
    if (Array.isArray(value)) return value.filter(isRecord);
  }
  const data = payload.data;
  if (Array.isArray(data)) return data.filter(isRecord);
  if (isRecord(data)) return extractRows(data);
  return [];
}

export function isRecord(value: unknown): value is AdminRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** First non-empty string/number among candidate keys, for card titles etc. */
export function pickText(row: AdminRecord, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

export function pickNumber(row: AdminRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

export async function fetchRows(
  path: string,
  query?: Record<string, string | number | undefined>,
): Promise<AdminRecord[]> {
  const clean: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== '') clean[key] = value;
  }
  const payload = await apiClient.get<unknown>(path, clean);
  return extractRows(payload);
}

export async function fetchObject(path: string): Promise<AdminRecord> {
  const payload = await apiClient.get<unknown>(path);
  return isRecord(payload) ? payload : {};
}

export async function postRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.post<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export async function patchRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.patch<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export async function putRecord(
  path: string,
  body: Record<string, unknown>,
): Promise<AdminRecord> {
  const payload = await apiClient.put<unknown>(path, body);
  return isRecord(payload) ? payload : {};
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `₹${Math.round(value).toLocaleString('en-IN')}`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return Math.round(value).toLocaleString('en-IN');
}


/** Short English error for Admin screens; validation reasons stay visible. */
export function adminErrorMessage(error: unknown): string {
  if (error instanceof Error && !(error instanceof ApiError) && error.message) {
    return error.message;
  }
  if (
    error instanceof ApiError &&
    (error.status === 400 || error.status === 409 || error.status === 422) &&
    error.message
  ) {
    return error.message;
  }
  const friendly = toUserFacingError(error);
  return friendly.message;
}
