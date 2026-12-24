import { monthShort, type Locale, type TFunction } from '@teacher/i18n';
import { clockParts, dayLabel } from './rules';

export const clockText = (iso: string, t: TFunction): string => {
  const { hour, minute, pm } = clockParts(iso);
  return `${hour}:${minute} ${t(pm ? 'inbox.time.pm' : 'inbox.time.am')}`;
};

/** "Today", "Yesterday" or "5 Oct" (with the year when it is not this year). */
export const dayText = (iso: string, now: Date, locale: Locale, t: TFunction): string => {
  const label = dayLabel(iso, now);
  if (label.kind === 'today') return t('inbox.time.today');
  if (label.kind === 'yesterday') return t('inbox.time.yesterday');
  const month = monthShort(locale, label.month);
  return label.year === null ? t('inbox.time.date', { day: label.day, month }) : t('inbox.time.dateYear', { day: label.day, month, year: label.year });
};

/** Right-hand time of a conversation row: the clock for today, otherwise the day. Empty without a date. */
export const rowTimeText = (iso: string | null, now: Date, locale: Locale, t: TFunction): string => {
  if (!iso || Number.isNaN(Date.parse(iso))) return '';
  return dayLabel(iso, now).kind === 'today' ? clockText(iso, t) : dayText(iso, now, locale, t);
};
