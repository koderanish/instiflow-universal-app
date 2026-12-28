const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = (n: number) => String(n).padStart(2, '0');

export const dateKey = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const monthKey = (d: Date): string => dateKey(d).slice(0, 7);

export const monthLabel = (month: string): string => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[(m ?? 1) - 1] ?? ''} ${y ?? ''}`.trim();
};

export const shiftMonth = (month: string, delta: number): string => {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y ?? 1970, (m ?? 1) - 1 + delta, 1);
  return monthKey(d);
};

export const longDate = (d: Date): string => `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;

export const greeting = (d: Date): string => {
  const h = d.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
};

/** '07:12' -> '7:12 AM'. Returns the input when it is not HH:MM. */
export const formatClock = (hhmm: string | null | undefined): string => {
  if (!hhmm) return '';
  const match = /^(\d{1,2}):(\d{2})/.exec(hhmm);
  if (!match) return hhmm;
  const h = Number(match[1]);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 === 0 ? 12 : h % 12}:${match[2]} ${suffix}`;
};

export type DayCell = { day: number; key: string } | null;

/** Monday-first grid for a month. Leading blanks are null. The last row is not padded. */
export const monthGrid = (month: string): DayCell[] => {
  const [y, m] = month.split('-').map(Number);
  const year = y ?? 1970;
  const index = (m ?? 1) - 1;
  const lead = (new Date(year, index, 1).getDay() + 6) % 7;
  const total = new Date(year, index + 1, 0).getDate();
  const cells: DayCell[] = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= total; day += 1) cells.push({ day, key: `${month}-${pad(day)}` });
  return cells;
};

/** First name for greetings, title-cased ("vikash" -> "Vikash"). */
export const firstName = (fullName: string | null | undefined): string => {
  const first = (fullName ?? '').trim().split(/\s+/)[0] ?? '';
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : '';
};
