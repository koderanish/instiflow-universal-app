import { defaultT, type TFunction } from '@parent/i18n/translate';
import type { Notice } from '@parent/types/parent';
import type { InboxItem } from '@shared/notifications/rules';

import type { Tone } from './status-copy';

/** Filter value for "everything". It is a key, not a label: show it with `t('account.inbox.all')`. */
export const ALL_CATEGORIES = 'All';

const titleCase = (text: string): string =>
  text
    .trim()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/(^|\s)\S/g, (c) => c.toUpperCase());

export const categoryLabel = (category: string | null | undefined): string | null => {
  const text = (category ?? '').trim();
  return text ? titleCase(text) : null;
};

/** Distinct category labels in first-seen order, for the filter row. */
export const noticeCategories = (notices: Notice[]): string[] => {
  const seen: string[] = [];
  for (const n of notices) {
    const label = categoryLabel(n.category);
    if (label && !seen.includes(label)) seen.push(label);
  }
  return seen;
};

export const filterNotices = (notices: Notice[], category: string): Notice[] =>
  category === ALL_CATEGORIES ? notices : notices.filter((n) => categoryLabel(n.category) === category);

/** Urgent and important notices get a coloured marker; everything else stays plain. */
export const priorityInfo = (priority: string | null | undefined, t: TFunction = defaultT): { label: string; tone: Tone } | null => {
  switch ((priority ?? '').trim().toLowerCase()) {
    case 'urgent':
    case 'critical':
      return { label: t('account.notice.urgent'), tone: 'bad' };
    case 'high':
    case 'important':
      return { label: t('account.notice.important'), tone: 'warn' };
    default:
      return null;
  }
};

/**
 * Parent Inbox list = shared notification inbox (Send Update, saved per
 * parent user) + older child notices. The old screen read only
 * /parent/children/:id/notices, so a Send Update saved in
 * notification_inbox never showed. Inbox rows keep their id + unread
 * state for mark-read; a notice with the same title+body as an inbox
 * row is dropped so one update never shows twice. Newest first.
 */
export function mergeParentInbox(notices: Notice[], inbox: InboxItem[]): Notice[] {
  const key = (title: string, body: string | null) =>
    `${title.trim().toLowerCase()}\n${(body ?? '').trim().toLowerCase()}`;
  const inboxKeys = new Set(inbox.map((item) => key(item.title, item.body)));
  const fromInbox: Notice[] = inbox.map((item) => ({
    id: Number(item.id) || 0,
    inboxId: item.id,
    unread: !item.read,
    title: item.title,
    content: item.body,
    category: item.category,
    priority: null,
    postedAt: item.createdAt ?? '',
  }));
  const rest = notices.filter((n) => !inboxKeys.has(key(n.title, n.content)));
  const when = (n: Notice) => {
    const time = Date.parse(n.postedAt);
    return Number.isNaN(time) ? 0 : time;
  };
  return [...fromInbox, ...rest].sort((a, b) => when(b) - when(a));
}

export const parentUnreadCount = (inbox: InboxItem[]): number =>
  inbox.filter((item) => !item.read).length;
