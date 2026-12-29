/**
 * Support Staff duties — pure parsing and rules, no React, no network.
 *
 * A support duty is one piece of assigned work for one person on one day:
 * clean a corridor, water the plants, fill drinking water, help in the
 * office. The backend may spell fields a few ways (duty_date / date,
 * photo_required / requires_photo), so every row is read by name here and
 * the screens only ever see the clean shape below.
 */

export type SupportDutyStatus =
  | 'assigned'
  | 'in_progress'
  | 'blocked'
  | 'completed'
  | 'cancelled';

export type SupportDutyPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface SupportDuty {
  id: string;
  title: string;
  location: string | null;
  /** YYYY-MM-DD, or null when the backend sent no usable date. */
  date: string | null;
  /** HH:MM (24h) start time, or null. */
  startTime: string | null;
  endTime: string | null;
  instructions: string | null;
  priority: SupportDutyPriority;
  status: SupportDutyStatus;
  photoRequired: boolean;
  /** Proof photo already saved on the server, when the backend sends one. */
  photoUrl: string | null;
  /** Why the duty is blocked / a note from the last update. */
  note: string | null;
}

type Row = Record<string, unknown>;

function isRow(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(row: Row, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function truthy(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['true', 'yes', '1', 'required'].includes(value.trim().toLowerCase());
  return false;
}

/** Backend status spellings folded into the five the app shows. */
export function normalizeDutyStatus(value: unknown): SupportDutyStatus {
  const raw = typeof value === 'string' ? value.trim().toLowerCase().replace(/[\s-]+/g, '_') : '';
  switch (raw) {
    case 'in_progress':
    case 'started':
    case 'accepted':
    case 'working':
      return 'in_progress';
    case 'blocked':
    case 'stuck':
    case 'on_hold':
      return 'blocked';
    case 'completed':
    case 'complete':
    case 'done':
    case 'finished':
      return 'completed';
    case 'cancelled':
    case 'canceled':
      return 'cancelled';
    default:
      // assigned / pending / new / unknown all read as "not started yet".
      return 'assigned';
  }
}

export function normalizePriority(value: unknown): SupportDutyPriority {
  const raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (raw === 'urgent') return 'urgent';
  if (raw === 'high') return 'high';
  if (raw === 'low') return 'low';
  return 'normal';
}

function dateOf(row: Row): string | null {
  const raw = text(row, ['task_date', 'duty_date', 'date', 'due_date', 'scheduled_date', 'day']);
  if (!raw) return null;
  const match = /^(\d{4}-\d{2}-\d{2})/.exec(raw);
  return match ? match[1]! : null;
}

function timeOf(row: Row, keys: readonly string[]): string | null {
  const raw = text(row, keys);
  if (!raw) return null;
  const match = /(\d{1,2}):(\d{2})/.exec(raw);
  if (!match) return null;
  return `${match[1]!.padStart(2, '0')}:${match[2]}`;
}

/** One backend row -> one clean duty, or null when it has no id to act on. */
export function parseSupportDuty(value: unknown): SupportDuty | null {
  if (!isRow(value)) return null;
  const id = text(value, ['id', 'duty_id', 'task_id']);
  if (!id) return null;
  return {
    id,
    title:
      text(value, ['title', 'duty_label', 'duty_type', 'name', 'task']) ?? 'Duty',
    location: text(value, ['location', 'place', 'area', 'assigned_area']),
    date: dateOf(value),
    startTime: timeOf(value, ['start_time', 'time', 'scheduled_time', 'due_time']),
    endTime: timeOf(value, ['end_time']),
    instructions: text(value, ['instructions', 'description', 'details', 'notes']),
    priority: normalizePriority(value.priority),
    status: normalizeDutyStatus(value.status),
    photoRequired:
      truthy(value.photo_required) ||
      truthy(value.requires_photo) ||
      truthy(value.photo_proof_required) ||
      truthy(value.proof_required),
    photoUrl: text(value, ['photo_url', 'proof_photo_url', 'proof_url', 'photo']),
    note: text(value, ['blocked_reason', 'status_note', 'completion_note', 'note']),
  };
}

export function parseSupportDuties(rows: readonly unknown[]): SupportDuty[] {
  const seen = new Set<string>();
  const duties: SupportDuty[] = [];
  for (const row of rows) {
    const duty = parseSupportDuty(row);
    if (!duty || seen.has(duty.id)) continue;
    seen.add(duty.id);
    duties.push(duty);
  }
  return duties;
}

const PRIORITY_ORDER: Record<SupportDutyPriority, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
const STATUS_ORDER: Record<SupportDutyStatus, number> = {
  blocked: 0,
  in_progress: 1,
  assigned: 2,
  completed: 3,
  cancelled: 4,
};

/** Open work first (blocked, then doing, then waiting), urgent and early first. */
export function sortDuties(duties: readonly SupportDuty[]): SupportDuty[] {
  return [...duties].sort((a, b) => {
    if (STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) {
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    }
    if (PRIORITY_ORDER[a.priority] !== PRIORITY_ORDER[b.priority]) {
      return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    }
    const timeA = a.startTime ?? '99:99';
    const timeB = b.startTime ?? '99:99';
    if (timeA !== timeB) return timeA < timeB ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
}

export interface DutySplit {
  /** Duties for today (undated open duties count as today — never hidden). */
  today: SupportDuty[];
  /** Past duties and finished work, newest day first. */
  history: SupportDuty[];
  /** Duties dated after today. */
  upcoming: SupportDuty[];
}

export function splitDuties(duties: readonly SupportDuty[], todayKey: string): DutySplit {
  const today: SupportDuty[] = [];
  const history: SupportDuty[] = [];
  const upcoming: SupportDuty[] = [];
  for (const duty of duties) {
    if (duty.date && duty.date > todayKey) {
      upcoming.push(duty);
    } else if (duty.date && duty.date < todayKey) {
      history.push(duty);
    } else {
      today.push(duty);
    }
  }
  history.sort((a, b) => {
    const dateA = a.date ?? '';
    const dateB = b.date ?? '';
    if (dateA !== dateB) return dateA < dateB ? 1 : -1;
    return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  });
  upcoming.sort((a, b) => ((a.date ?? '') < (b.date ?? '') ? -1 : 1));
  return { today: sortDuties(today), history, upcoming: sortDuties(upcoming) };
}

export type DutyAction = 'start' | 'complete' | 'blocked';

/** Buttons a duty may show. Finished work shows none. */
export function dutyActions(status: SupportDutyStatus): DutyAction[] {
  switch (status) {
    case 'assigned':
      return ['start', 'blocked'];
    case 'in_progress':
      return ['complete', 'blocked'];
    case 'blocked':
      return ['start'];
    default:
      return [];
  }
}

export function actionLabel(action: DutyAction, status: SupportDutyStatus): string {
  if (action === 'start') return status === 'blocked' ? 'Resume duty' : 'Start duty';
  if (action === 'complete') return 'Mark done';
  return 'Problem — cannot do';
}

/** Wire status for an action. */
export function actionStatus(action: DutyAction): SupportDutyStatus {
  if (action === 'start') return 'in_progress';
  if (action === 'complete') return 'completed';
  return 'blocked';
}

/**
 * Photo proof gate: a duty that asks for a photo cannot be marked done
 * until a photo is taken (or one is already saved on the server).
 */
export function canComplete(duty: SupportDuty, hasNewPhoto: boolean): boolean {
  if (duty.status !== 'in_progress') return false;
  if (!duty.photoRequired) return true;
  return hasNewPhoto || !!duty.photoUrl;
}

export function statusLabel(status: SupportDutyStatus): string {
  switch (status) {
    case 'in_progress':
      return 'Doing now';
    case 'blocked':
      return 'Problem';
    case 'completed':
      return 'Done';
    case 'cancelled':
      return 'Cancelled';
    default:
      return 'To do';
  }
}

export function priorityLabel(priority: SupportDutyPriority): string | null {
  if (priority === 'urgent') return 'Urgent';
  if (priority === 'high') return 'High';
  if (priority === 'low') return 'Low';
  return null;
}

/** Backend cap for photo_base64 (see resolveDutyPhoto). */
export const MAX_PHOTO_BASE64_LENGTH = 2_000_000;

export function photoTooLarge(photoBase64: string | null | undefined): boolean {
  return !!photoBase64 && photoBase64.length > MAX_PHOTO_BASE64_LENGTH;
}

/**
 * Body for PUT /duties/my/tasks/:id/status — exact backend contract:
 * { status: IN_PROGRESS|COMPLETED|BLOCKED, reason? (blocked),
 *   photo_base64?, photo_mime?, client_mutation_id }.
 * The backend validates the photo (magic bytes, size cap) and stores
 * it as photo_url; a same-status retry returns the saved row.
 */
export function buildStatusBody(input: {
  action: DutyAction;
  reason?: string | null;
  photoBase64?: string | null;
  clientMutationId: string;
}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    status: actionStatus(input.action).toUpperCase(),
    client_mutation_id: input.clientMutationId,
  };
  const reason = input.reason?.trim();
  if (reason && input.action === 'blocked') body.reason = reason;
  if (input.photoBase64) {
    body.photo_base64 = input.photoBase64;
    body.photo_mime = 'image/jpeg';
  }
  return body;
}
