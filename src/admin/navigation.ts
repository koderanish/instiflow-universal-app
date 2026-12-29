import type { Href } from 'expo-router';

/**
 * Plain Admin paths — never route-group segments like /(app)/(tabs).
 * Group segments are file-system detail, not URL. Every Admin shortcut
 * builds its href here so one wrong shape cannot silently bounce a tap
 * back to Today again.
 */
export const ADMIN_PATHS = {
  today: '/admin',
  students: '/admin/students',
  finance: '/admin/finance',
  more: '/admin/more',
  admission: '/admin/admission',
  collect: '/admin/collect',
  sendUpdate: '/admin/send-update',
  notifications: '/notifications',
  preview: '/admin/preview',
  displayQr: '/admin/display-qr',
  schoolLocation: '/admin/school-location',
  scanAttendance: '/admin/scan-attendance',
  changePassword: '/admin/change-password',
} as const;

export function moduleHref(key: string): Href {
  return `/admin/module/${encodeURIComponent(key)}` as Href;
}

export function chatHref(id: string): Href {
  return `/admin/chat/${encodeURIComponent(id)}` as Href;
}

/** Visible build stamp: a screenshot proves which bundle is live. */
export const ADMIN_BUILD = 'admin-stable-13';
