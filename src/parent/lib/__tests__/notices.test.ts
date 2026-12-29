import { ALL_CATEGORIES, categoryLabel, filterNotices, mergeParentInbox, noticeCategories, parentUnreadCount, priorityInfo } from '../notices';
import type { Notice } from '@parent/types/parent';

const notice = (id: number, category: string | null, priority: string | null = null): Notice => ({
  id,
  title: `Notice ${id}`,
  content: null,
  category,
  priority,
  postedAt: '2026-10-03T08:15:00.000Z',
});

const list = [notice(1, 'meeting'), notice(2, 'Fees'), notice(3, 'meeting'), notice(4, null), notice(5, ' ')];

describe('notices', () => {
  it('labels categories', () => {
    expect(categoryLabel('parent_meeting')).toBe('Parent Meeting');
    expect(categoryLabel(' ')).toBeNull();
    expect(categoryLabel(null)).toBeNull();
  });

  it('lists distinct categories in order', () => {
    expect(noticeCategories(list)).toEqual(['Meeting', 'Fees']);
  });

  it('filters by category', () => {
    expect(filterNotices(list, ALL_CATEGORIES)).toHaveLength(5);
    expect(filterNotices(list, 'Meeting').map((n) => n.id)).toEqual([1, 3]);
    expect(filterNotices(list, 'Nothing')).toEqual([]);
  });

  it('only marks urgent and important priority', () => {
    expect(priorityInfo('URGENT')).toEqual({ label: 'Urgent', tone: 'bad' });
    expect(priorityInfo('high')).toEqual({ label: 'Important', tone: 'warn' });
    expect(priorityInfo('normal')).toBeNull();
    expect(priorityInfo(null)).toBeNull();
  });

  it('merges Send Update inbox rows with child notices, newest first', () => {
    const merged = mergeParentInbox(
      [{ ...notice(9, 'meeting'), title: 'Old notice', content: 'Bring books', postedAt: '2026-12-28T08:00:00.000Z' }],
      [
        { id: '15', title: 'School closed', body: 'Holiday tomorrow', category: 'notices', createdAt: '2026-12-29T08:00:00.000Z', read: false },
        { id: '14', title: 'Fees due', body: 'Pay by Friday', category: 'fees', createdAt: '2026-12-27T08:00:00.000Z', read: true },
      ],
    );
    expect(merged.map((n) => n.title)).toEqual(['School closed', 'Old notice', 'Fees due']);
    expect(merged[0]).toMatchObject({ inboxId: '15', unread: true, content: 'Holiday tomorrow' });
    expect(merged[2]).toMatchObject({ inboxId: '14', unread: false });
  });

  it('does not show the same update twice', () => {
    const merged = mergeParentInbox(
      [{ ...notice(9, 'notices'), title: 'School closed', content: 'Holiday tomorrow' }],
      [{ id: '15', title: 'School closed', body: 'Holiday tomorrow', category: 'notices', createdAt: '2026-12-29T08:00:00.000Z', read: false }],
    );
    expect(merged).toHaveLength(1);
    expect(merged[0]?.inboxId).toBe('15');
  });

  it('counts unread inbox rows for the bell badge', () => {
    expect(
      parentUnreadCount([
        { id: '1', title: 'A', body: null, category: null, createdAt: null, read: false },
        { id: '2', title: 'B', body: null, category: null, createdAt: null, read: true },
      ]),
    ).toBe(1);
    expect(parentUnreadCount([])).toBe(0);
  });
});
