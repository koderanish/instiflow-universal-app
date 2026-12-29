import { pickText, type AdminRecord } from './api';
import { SUPPORT_STAFF_DESIGNATIONS } from './staff-jobs';

/**
 * Admin: assign a duty to Support Staff. Pure helpers — who can be picked,
 * what body is sent, and how today's list reads. The form picks a person
 * from a dropdown, never free-text name matching.
 */

export interface SupportStaffOption {
  /** Employee id sent to the backend. */
  value: string;
  /** "Raju Kumar · Cleaner" */
  label: string;
  name: string;
  designation: string;
}

const SUPPORT_DESIGNATION_WORDS = [
  'water attendant',
  'gardener',
  'mali',
  'cleaner',
  'housekeeping',
  'helper',
  'peon',
  'sweeper',
  'caretaker',
  'watchman',
  'support staff',
  'support',
];

const SUPPORT_ROLE_WORDS = [
  'support_staff',
  'support_agent',
  'supporting_staff',
  'support',
  'helper',
  'cleaner',
  'housekeeping',
  'gardener',
  'mali',
  'water_attendant',
  'peon',
  'sweeper',
  'caretaker',
];

const NEVER_SUPPORT_WORDS = [
  'bus_attendant',
  'bus attendant',
  'driver',
  'teacher',
  'principal',
  'accountant',
  'clerk',
  'admin',
];

function wordsOf(row: AdminRecord): string[] {
  const words: string[] = [];
  const push = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) {
      words.push(value.trim().toLowerCase().replace(/[\s-]+/g, '_'));
      words.push(value.trim().toLowerCase());
    } else if (Array.isArray(value)) {
      for (const entry of value) push(entry);
    }
  };
  push(row.designation);
  push(row.work);
  push(row.role);
  push(row.role_code);
  push(row.role_codes);
  push(row.role_names);
  push(row.roles);
  push(row.badge);
  return words;
}

function isSupportRow(row: AdminRecord): boolean {
  // Candidates endpoint rows are already backend-filtered eligible
  // support staff; a support login counts even with designation Other.
  if (row.has_support_login === true) return true;
  const words = wordsOf(row);
  const designation = (pickText(row, ['designation']) ?? '').toLowerCase();
  // A bus attendant / driver / teacher is never support, whatever else the
  // row carries (same guard as the route-setup attendant dropdown).
  if (
    words.some((word) =>
      NEVER_SUPPORT_WORDS.some((never) => word === never || word === never.replace(/ /g, '_')),
    ) &&
    !words.some((word) => SUPPORT_ROLE_WORDS.includes(word))
  ) {
    return false;
  }
  if (words.some((word) => SUPPORT_ROLE_WORDS.includes(word))) return true;
  if (SUPPORT_DESIGNATION_WORDS.some((word) => designation === word)) return true;
  // Department Support alone is not enough (office staff sit there too);
  // it counts only with a support designation beside it.
  return false;
}

function isActiveRow(row: AdminRecord): boolean {
  const status = (pickText(row, ['status', 'employment_status']) ?? '').toLowerCase();
  if (!status) return true;
  return !['left', 'inactive', 'resigned', 'terminated', 'disabled'].includes(status);
}

/** Support staff who can be given a duty, deduped, name order. */
export function supportStaffOptions(rows: readonly AdminRecord[]): SupportStaffOption[] {
  const seen = new Set<string>();
  const options: SupportStaffOption[] = [];
  for (const row of rows) {
    const id = pickText(row, ['id', 'employee_id']);
    const name = pickText(row, ['full_name', 'name', 'employee_name']);
    if (!id || !name || seen.has(id)) continue;
    if (!isActiveRow(row) || !isSupportRow(row)) continue;
    seen.add(id);
    const rawDesignation = pickText(row, ['designation', 'employee_designation']) ?? '';
    const designation =
      (SUPPORT_STAFF_DESIGNATIONS as readonly string[]).find(
        (entry) => entry.toLowerCase() === rawDesignation.toLowerCase(),
      ) ??
      (rawDesignation.toLowerCase() === 'mali' ? 'Gardener' : rawDesignation || 'Support Staff');
    const noLogin = row.has_login === false && row.has_support_login !== true;
    options.push({
      value: id,
      label: `${name} · ${designation}${noLogin ? ' · No app login yet' : ''}`,
      name,
      designation,
    });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}

export type DutyPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface AssignDutyForm {
  title: string;
  /** Employee id from the dropdown. */
  staffId: string | null;
  location: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, optional. */
  time: string;
  instructions: string;
  priority: DutyPriority;
  photoRequired: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidDutyDate(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!);
  return date.getFullYear() === y && date.getMonth() === m! - 1 && date.getDate() === d;
}

export function isValidDutyTime(value: string): boolean {
  return TIME_RE.test(value.trim());
}

/**
 * Body for POST /duties/tasks (admin assigns one duty to one person).
 * Throws a short English message the form can show as-is.
 */
export function buildAssignDutyBody(
  form: AssignDutyForm,
  clientMutationId?: string,
): Record<string, unknown> {
  const title = form.title.trim();
  if (!title) throw new Error('Duty name is required. Example: Clean Class 5 corridor.');
  if (!form.staffId) throw new Error('Pick the staff member from the list.');
  const date = form.date.trim();
  if (!isValidDutyDate(date)) throw new Error('Date must be like 2026-12-29.');
  const time = form.time.trim();
  if (time && !isValidDutyTime(time)) throw new Error('Time must be like 07:30.');
  const body: Record<string, unknown> = {
    title,
    employee_id: /^\d+$/.test(form.staffId) ? Number(form.staffId) : form.staffId,
    task_date: date,
    priority: form.priority,
    photo_required: form.photoRequired,
    ...(clientMutationId ? { client_mutation_id: clientMutationId } : {}),
  };
  if (form.location.trim()) body.location = form.location.trim();
  if (time) body.start_time = time;
  if (form.instructions.trim()) body.instructions = form.instructions.trim();
  return body;
}

/** Status words the admin list shows, in plain English. */
export function dutyStatusLabel(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
  switch (raw) {
    case 'in_progress':
    case 'started':
    case 'accepted':
      return 'Doing now';
    case 'blocked':
    case 'problem_reported':
    case 'stuck':
    case 'on_hold':
      return 'Problem';
    case 'completed':
    case 'done':
      return 'Done';
    case 'cancelled':
    case 'canceled':
      return 'Cancelled';
    default:
      return 'To do';
  }
}

function dutyDateOf(row: AdminRecord): string | null {
  const raw = pickText(row, ['task_date', 'duty_date', 'date', 'due_date', 'scheduled_date']);
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1]! : null;
}

/** Today's duties only, open work first. Undated rows stay visible. */
export function todayDutyRows(
  rows: readonly AdminRecord[],
  todayKey: string,
): AdminRecord[] {
  const order = (row: AdminRecord) => {
    const label = dutyStatusLabel(row.status);
    return label === 'Problem' ? 0 : label === 'Doing now' ? 1 : label === 'To do' ? 2 : 3;
  };
  return rows
    .filter((row) => {
      const date = dutyDateOf(row);
      return date === null || date === todayKey;
    })
    .sort((a, b) => order(a) - order(b));
}
