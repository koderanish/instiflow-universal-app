/**
 * Bulk student paste: one student per line, optional parent mobile.
 *
 * Accepted lines (parent mobile optional, any common separator):
 *   Aarav Sharma
 *   Aarav Sharma, 9876543210
 *   Aarav Sharma - +91 98765 43210
 *   1. Aarav Sharma	9876543210
 *
 * Pure parsing/planning so the sheet can preview exactly what will happen
 * before anything is saved, and so dedupe rules are unit-tested.
 * Saving uses POST /api/students/bulk (see normalizeBulkEndpointResult).
 */

export const BULK_STUDENT_LIMIT = 100;

export interface BulkStudentRow {
  /** Original line, trimmed. */
  raw: string;
  name: string;
  /** 10-digit parent mobile, or null when the line has none. */
  mobile: string | null;
  /** Why this line cannot be saved as-is, when it cannot. */
  issue: 'no-name' | 'bad-mobile' | null;
}

export type BulkRowStatus = 'ready' | 'duplicate' | 'already-in-class' | 'invalid' | 'over-limit';

export interface PlannedBulkRow extends BulkStudentRow {
  status: BulkRowStatus;
}

export interface BulkPlan {
  rows: PlannedBulkRow[];
  ready: PlannedBulkRow[];
  skipped: PlannedBulkRow[];
}

/** Name comparison key: case/space/punctuation-insensitive. */
export function normalizeStudentName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[.'’]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Indian mobile from free text: digits only, a leading 91 (12 digits) or 0
 * (11 digits) is dropped. Returns the 10-digit number, or null when the
 * text is not a plausible mobile.
 */
export function normalizeMobile(text: string): string | null {
  let digits = text.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** Trailing phone-like chunk: separators then digits/spaces/+/- at line end. */
const TRAILING_MOBILE = /^(.*?)[\s,;|\t-]+(\+?\d[\d\s-]{8,}\d)$/;

function parseLine(rawLine: string): BulkStudentRow | null {
  const raw = rawLine.trim();
  if (!raw) return null;
  // Drop list markers teachers copy from registers/WhatsApp: "1.", "1)", "-".
  const line = raw.replace(/^(?:\d{1,3}[.)]|[-•*])\s+/, '').trim();
  if (!line) return null;

  let name = line;
  let mobile: string | null = null;
  let issue: BulkStudentRow['issue'] = null;

  const match = TRAILING_MOBILE.exec(line);
  const matchedName = match?.[1];
  const matchedMobile = match?.[2];
  if (matchedName !== undefined && matchedMobile !== undefined) {
    const candidate = normalizeMobile(matchedMobile);
    if (candidate) {
      name = matchedName.trim();
      mobile = candidate;
    } else if (matchedMobile.replace(/\D/g, '').length >= 7) {
      // Looks like a phone number but is not a valid mobile: keep the name,
      // flag the line instead of silently saving a wrong number.
      name = matchedName.trim();
      issue = 'bad-mobile';
    }
  }
  name = name.replace(/[\s,;|:-]+$/, '').replace(/\s+/g, ' ').trim();
  if (!name || !/[a-zA-Z\u0900-\u097F]/.test(name)) issue = 'no-name';
  return { raw, name, mobile, issue };
}

export function parseBulkStudents(text: string): BulkStudentRow[] {
  const rows: BulkStudentRow[] = [];
  for (const line of text.split(/\r?\n/)) {
    const row = parseLine(line);
    if (row) rows.push(row);
  }
  return rows;
}

/**
 * Decide each row before saving:
 * - invalid lines never save;
 * - a name already on the section roster is skipped (already-in-class);
 * - repeats inside the paste are skipped (duplicate). Same name with two
 *   different parent mobiles is kept twice — siblings/twins can share a
 *   name; a repeat with no mobile, or the same mobile, is a duplicate;
 * - rows past the limit are skipped, never silently dropped.
 */
export function planBulkStudents(
  rows: readonly BulkStudentRow[],
  existingNames: readonly string[],
  limit: number = BULK_STUDENT_LIMIT,
): BulkPlan {
  const roster = new Set(existingNames.map(normalizeStudentName).filter(Boolean));
  const accepted: PlannedBulkRow[] = [];
  const planned: PlannedBulkRow[] = rows.map((row, index) => {
    let status: BulkRowStatus;
    if (row.issue) status = 'invalid';
    else if (index >= limit) status = 'over-limit';
    else if (roster.has(normalizeStudentName(row.name))) status = 'already-in-class';
    else if (
      accepted.some(
        (prev) =>
          normalizeStudentName(prev.name) === normalizeStudentName(row.name) &&
          (prev.mobile === null || row.mobile === null || prev.mobile === row.mobile),
      )
    ) {
      status = 'duplicate';
    } else status = 'ready';
    const plannedRow: PlannedBulkRow = { ...row, status };
    if (status === 'ready') accepted.push(plannedRow);
    return plannedRow;
  });
  return {
    rows: planned,
    ready: planned.filter((row) => row.status === 'ready'),
    skipped: planned.filter((row) => row.status !== 'ready'),
  };
}

export interface BulkCreateOutcome {
  row: PlannedBulkRow;
  studentId: number | null;
  /** Parent mobile matched an existing guardian and was linked (sibling reuse). */
  guardianLinked: boolean;
  /** Student saved but no existing guardian matched the mobile. */
  guardianPending: boolean;
  error: string | null;
  /** Server skipped this row (e.g. duplicate); not a failure. */
  skippedReason?: string | null;
}

export interface BulkEndpointEntry {
  name: string;
  reason: string | null;
}

export interface BulkEndpointResult {
  /** Names the server says it added, when it lists them. */
  addedNames: string[] | null;
  addedCount: number;
  skipped: BulkEndpointEntry[];
  failed: BulkEndpointEntry[];
  feesSkipped: boolean;
}

function bulkEntries(value: unknown): BulkEndpointEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: BulkEndpointEntry[] = [];
  for (const item of value) {
    if (typeof item === 'string' && item.trim()) {
      entries.push({ name: item.trim(), reason: null });
    } else if (item !== null && typeof item === 'object') {
      const row = item as Record<string, unknown>;
      const name = [row.full_name, row.name, row.student_name].find(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      );
      if (!name) continue;
      const reason = [row.reason, row.error, row.message, row.code].find(
        (v): v is string => typeof v === 'string' && v.trim().length > 0,
      );
      entries.push({ name: name.trim(), reason: reason?.trim() ?? null });
    }
  }
  return entries;
}

function bulkCount(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/**
 * POST /api/students/bulk result:
 * data { added, skipped, failed, counts, fees_skipped: true }.
 * added/skipped/failed may be entry lists or plain counts; counts mirrors
 * them. Normalize defensively so the report is honest either way.
 */
export function normalizeBulkEndpointResult(payload: unknown): BulkEndpointResult {
  const data =
    payload !== null && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const counts =
    data.counts !== null && typeof data.counts === 'object'
      ? (data.counts as Record<string, unknown>)
      : {};
  const addedEntries = bulkEntries(data.added);
  const skipped = bulkEntries(data.skipped);
  const failed = bulkEntries(data.failed);
  return {
    addedNames: Array.isArray(data.added) ? addedEntries.map((entry) => entry.name) : null,
    addedCount: bulkCount(counts.added, bulkCount(data.added, addedEntries.length)),
    skipped,
    failed,
    feesSkipped: data.fees_skipped === true,
  };
}
