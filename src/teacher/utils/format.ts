import type { Locale } from '@teacher/i18n';

/** Presentation-only helpers. No business data is fabricated here. */

/** The BCP 47 tag used for dates in each app language. */
export const dateLocaleTag = (locale: Locale): string => (locale === 'hi' ? 'hi-IN' : 'en-GB');

/** Formats a date in the app language (not the phone's), e.g. `formatLocaleDate(d, 'hi', { weekday: 'long' })`. */
export function formatLocaleDate(date: Date, locale: Locale, options: Intl.DateTimeFormatOptions): string {
  return date.toLocaleDateString(dateLocaleTag(locale), options);
}

export function getFirstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName.trim();
}

export function getTimeOfDayGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.charAt(0) ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? '') : '';
  return (first + last).toUpperCase();
}

/** Formats an ISO date string for list display; returns null when absent/invalid. */
export function formatShortDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Displays teacher-facing role labels; unknown roles are shown as-is. */
export function formatRoles(roles: string[]): string {
  const labels = roles.map((role) => {
    if (role.startsWith('custom_')) return role.replace(/^custom_/, '').replace(/_/g, ' ');
    return role.replace(/_/g, ' ');
  });
  return labels.join(', ');
}

/** Relative time for list rows ("just now", "5m ago", "2d ago", "Sep 8"). */
export function formatTimeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatShortDate(iso) ?? '';
}

/** Human label for a backend code: 'on_leave' -> 'On leave', 'ACTIVE' -> 'Active'. */
export function humanizeCode(value: string | null | undefined): string {
  const clean = value?.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}
