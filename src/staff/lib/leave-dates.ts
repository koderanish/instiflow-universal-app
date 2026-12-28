/** Pure date checks for the My Leave form. Dates are YYYY-MM-DD. */

const YMD = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidYmd(value: string): boolean {
  const match = YMD.exec(value.trim());
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function todayYmd(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Short error for the form, or null when the range can be sent. */
export function leaveRangeError(fromDate: string, toDate: string): string | null {
  if (!isValidYmd(fromDate)) return 'Enter the first day as YYYY-MM-DD.';
  if (!isValidYmd(toDate)) return 'Enter the last day as YYYY-MM-DD.';
  if (toDate.trim() < fromDate.trim()) return 'Last day cannot be before the first day.';
  return null;
}
