/**
 * School days are Indian Standard Time days (UTC+5:30, no DST). "Today" must not depend on the
 * phone's timezone, or a teacher travelling (or a phone set to UTC) marks the wrong day between
 * 00:00 and 05:30 IST.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60_000;

export type ISTParts = {
  year: number;
  /** 1 to 12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 is Sunday, like `Date#getDay`. */
  weekday: number;
};

const pad = (n: number): string => String(n).padStart(2, '0');

/** The wall-clock parts of `now` in IST. */
export const nowIST = (now: Date = new Date()): ISTParts => {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  };
};

/** Today's date in IST as `YYYY-MM-DD`. */
export const todayIST = (now: Date = new Date()): string => {
  const { year, month, day } = nowIST(now);
  return `${year}-${pad(month)}-${pad(day)}`;
};

/** The current IST time as `HH:MM` on a 24 hour clock. */
export const clockIST = (now: Date = new Date()): string => {
  const { hour, minute } = nowIST(now);
  return `${pad(hour)}:${pad(minute)}`;
};

/** Whole days from the `YYYY-MM-DD` date `from` to `to` (positive when `to` is later). */
export const daysBetweenISO = (from: string, to: string): number => {
  const toUTC = (iso: string): number => {
    const [y, m, d] = iso.split('-').map(Number);
    return Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  };
  return Math.round((toUTC(to) - toUTC(from)) / 86_400_000);
};
