import { pickText, type AdminRecord } from './api';

/** Human label for a raw backend value: dates, snake_case, statuses. */
export function humanizeValue(value: string): string {
  const text = value.trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (iso) {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const day = Number(iso[3]);
    const month = months[Number(iso[2]) - 1] ?? iso[2];
    return `${day} ${month} ${iso[1]}`;
  }
  if (/^[a-z0-9]+(_[a-z0-9]+)+$/.test(text)) {
    return text
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
  return text;
}

const NAME_KEYS = [
  'full_name', 'employee_name', 'applicant_name', 'staff_name', 'teacher_name',
  'student_name', 'user_name', 'requested_by_name', 'name',
] as const;

function nestedName(row: AdminRecord): string | null {
  for (const key of ['employee', 'applicant', 'user', 'staff', 'teacher', 'student']) {
    const nested = row[key];
    if (nested !== null && typeof nested === 'object' && !Array.isArray(nested)) {
      const record = nested as AdminRecord;
      const first = pickText(record, ['first_name']);
      const last = pickText(record, ['last_name']);
      if (first) return [first, last].filter(Boolean).join(' ');
      const name = pickText(record, [...NAME_KEYS]);
      if (name) return name;
    }
  }
  return null;
}

/** Row title: module keys first, then first+last, nested person, any name. */
export function rowTitle(row: AdminRecord, titleKeys: readonly string[], fallback: string): string {
  const direct = pickText(row, titleKeys);
  if (direct && !/^\d+$/.test(direct)) return humanizeValue(direct);
  const first = pickText(row, ['first_name']);
  const last = pickText(row, ['last_name']);
  if (first) return [first, last].filter(Boolean).join(' ');
  return nestedName(row) ?? pickText(row, [...NAME_KEYS]) ?? fallback;
}
