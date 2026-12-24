import { monthShort, weekdayShort, type Locale } from '@teacher/i18n';

/** "Mon 12 Oct" from YYYY-MM-DD in the given language; empty when the date is unreadable. */
export const formatDayLabel = (iso: string, locale: Locale): string => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return '';
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  // Local noon keeps the weekday stable across daylight-saving changes.
  const weekday = new Date(year, month - 1, day, 12).getDay();
  return `${weekdayShort(locale, weekday)} ${day} ${monthShort(locale, month)}`;
};
