import {
  appendMessage,
  badgeText,
  bumpConversation,
  buildRows,
  buildThread,
  clearListUnread,
  clearThreadUnread,
  contextLine,
  dayKey,
  dayLabel,
  clockParts,
  MESSAGE_MAX,
  parseConversation,
  parseConversationList,
  parseMessage,
  parseMessageCandidates,
  parseSentMessage,
  parseStartedConversation,
  parseThread,
  remainingChars,
  totalUnread,
  validateMessage,
  type InboxConversation,
  type InboxMessage,
  type InboxThread,
  type PendingMessage,
} from '../rules';

const convo = (over: Partial<InboxConversation> = {}): InboxConversation => ({
  id: '1',
  studentId: '9',
  studentName: 'Aarav Shah',
  className: 'Class 5A',
  parentName: 'Meera Shah',
  lastMessage: 'Hello',
  lastAt: '2026-10-02T04:00:00.000Z',
  unread: 0,
  ...over,
});

const msg = (over: Partial<InboxMessage> = {}): InboxMessage => ({ id: 'm1', sender: 'parent', senderName: 'Meera Shah', body: 'Hi', createdAt: '2026-10-02T04:00:00.000Z', ...over });

describe('parsers', () => {
  it('reads a conversation exactly as the API shapes it', () => {
    expect(
      parseConversation({ id: '12', studentId: '9', studentName: 'Aarav Shah', className: 'Class 5A', parentName: 'Meera', lastMessage: 'Hi', lastAt: '2026-10-02T04:00:00.000Z', unread: 3 }),
    ).toEqual({ id: '12', studentId: '9', studentName: 'Aarav Shah', className: 'Class 5A', parentName: 'Meera', lastMessage: 'Hi', lastAt: '2026-10-02T04:00:00.000Z', unread: 3 });
  });

  it('copes with nulls, numbers for ids and odd unread values', () => {
    const c = parseConversation({ id: 7, studentId: null, studentName: ' ', className: null, parentName: null, lastMessage: null, lastAt: null, unread: -2 });
    expect(c).toEqual({ id: '7', studentId: null, studentName: null, className: null, parentName: '', lastMessage: '', lastAt: null, unread: 0 });
    expect(parseConversation({ id: 1, unread: 2.9 })?.unread).toBe(2);
  });

  it('drops entries that are not conversations', () => {
    expect(parseConversation(null)).toBeNull();
    expect(parseConversation({ parentName: 'x' })).toBeNull();
    expect(parseConversationList({ conversations: [{ id: '1' }, 5, { nope: true }, { id: 2 }] }).map((c) => c.id)).toEqual(['1', '2']);
    expect(parseConversationList(undefined)).toEqual([]);
    expect(parseConversationList({ conversations: 'x' })).toEqual([]);
  });

  it('reads messages and treats anything that is not "parent" as the school', () => {    expect(parseMessage({ id: '5', sender: 'parent', senderName: 'A', body: 'Hi', createdAt: '2026-10-02T04:00:00.000Z' })?.sender).toBe('parent');
    expect(parseMessage({ id: '5', sender: 'school', senderName: null, body: 'Hi', createdAt: '2026-10-02T04:00:00.000Z' })).toMatchObject({ sender: 'school', senderName: null });
    expect(parseMessage({ id: '5', sender: 'x', body: 'Hi', createdAt: '2026-10-02T04:00:00.000Z' })?.sender).toBe('school');
    expect(parseMessage({ id: '5', body: 'Hi' })).toBeNull();
    expect(parseMessage({ id: '5', sender: 'parent', createdAt: '2026-10-02T04:00:00.000Z' })).toBeNull();
  });

  it('reads a thread and a sent message', () => {
    const thread = parseThread({ conversation: { id: '1', unread: 1 }, messages: [{ id: 'a', sender: 'parent', body: 'Hi', createdAt: '2026-10-02T04:00:00.000Z' }, { junk: 1 }] });
    expect(thread?.conversation.id).toBe('1');
    expect(thread?.messages).toHaveLength(1);
    expect(parseThread({ messages: [] })).toBeNull();
    expect(parseThread({ conversation: { id: '1' } })?.messages).toEqual([]);
    expect(parseSentMessage({ message: { id: 'z', sender: 'school', body: 'Ok', createdAt: '2026-10-02T04:00:00.000Z' } })?.id).toBe('z');
    expect(parseSentMessage({})).toBeNull();
  });

  it('reads a started conversation (school-initiated thread)', () => {
    const started = parseStartedConversation({
      conversation: { id: 9, parentName: 'Amitesh', unread: 0 },
      message: { id: 'm7', sender: 'school', body: 'Hello', createdAt: '2026-10-03T04:00:00.000Z' },
    });
    expect(started?.conversation.id).toBe('9');
    expect(started?.message.id).toBe('m7');
    expect(parseStartedConversation(null)).toBeNull();
    expect(parseStartedConversation({ conversation: { id: '9' } })).toBeNull();
    expect(parseStartedConversation({ message: { id: 'm7' } })).toBeNull();
  });

  it('reads message candidates, skipping bad rows', () => {
    const rows = parseMessageCandidates({
      parents: [
        { parent_id: 3, user_id: 31, name: 'Amitesh', phone: '91623', children: 'Anish' },
        { parent_id: 'x', user_id: 32, name: 'Bad' },
        { parent_id: 4, user_id: 33, name: '  ' },
        7,
      ],
    });
    expect(rows).toEqual([{ parent_id: 3, user_id: 31, name: 'Amitesh', phone: '91623', children: 'Anish' }]);
    expect(parseMessageCandidates({})).toEqual([]);
    expect(parseMessageCandidates(null)).toEqual([]);
  });
});

describe('list helpers', () => {
  it('adds up unread and formats the badge', () => {
    expect(totalUnread([convo({ unread: 2 }), convo({ id: '2', unread: 3 }), convo({ id: '3' })])).toBe(5);
    expect(totalUnread([])).toBe(0);
    expect(badgeText(7)).toBe('7');
    expect(badgeText(99)).toBe('99');
    expect(badgeText(100)).toBe('99+');
    expect(badgeText(-1)).toBe('0');
  });

  it('builds the "student · class" line from whatever exists', () => {
    expect(contextLine(convo())).toBe('Aarav Shah · Class 5A');
    expect(contextLine(convo({ className: null }))).toBe('Aarav Shah');
    expect(contextLine(convo({ studentName: null, className: null }))).toBe('');
  });
});

describe('validation', () => {
  it('trims and rejects empty or too long replies', () => {
    expect(validateMessage('  Hello  ')).toEqual({ ok: true, body: 'Hello' });
    expect(validateMessage('   ')).toEqual({ ok: false, reason: 'empty' });
    expect(validateMessage('x'.repeat(MESSAGE_MAX))).toMatchObject({ ok: true });
    expect(validateMessage('x'.repeat(MESSAGE_MAX + 1))).toEqual({ ok: false, reason: 'too_long' });
  });

  it('shows the counter only near the limit', () => {
    expect(remainingChars('hi')).toBeNull();
    expect(remainingChars('x'.repeat(MESSAGE_MAX - 200))).toBe(200);
    expect(remainingChars('x'.repeat(MESSAGE_MAX))).toBe(0);
  });
});

describe('cache updates', () => {
  it('clears unread for one conversation only', () => {
    const list = [convo({ id: '1', unread: 2 }), convo({ id: '2', unread: 1 })];
    expect(clearListUnread(list, '1')?.map((c) => c.unread)).toEqual([0, 1]);
    expect(clearListUnread(undefined, '1')).toBeUndefined();
    const thread: InboxThread = { conversation: convo({ unread: 4 }), messages: [] };
    expect(clearThreadUnread(thread)?.conversation.unread).toBe(0);
    expect(clearThreadUnread(undefined)).toBeUndefined();
  });

  it('appends a sent message once and updates the last message', () => {
    const thread: InboxThread = { conversation: convo(), messages: [msg()] };
    const sent = msg({ id: 'm2', sender: 'school', body: 'Thanks', createdAt: '2026-10-02T05:00:00.000Z' });
    const next = appendMessage(thread, sent);
    expect(next?.messages.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(next?.conversation.lastMessage).toBe('Thanks');
    expect(appendMessage(next, sent)).toBe(next);
    expect(appendMessage(undefined, sent)).toBeUndefined();
  });

  it('moves a replied conversation to the top with its new preview', () => {
    const list = [convo({ id: '1' }), convo({ id: '2' }), convo({ id: '3' })];
    const sent = msg({ id: 'm9', sender: 'school', body: 'On it', createdAt: '2026-10-03T00:00:00.000Z' });
    const next = bumpConversation(list, '3', sent);
    expect(next?.map((c) => c.id)).toEqual(['3', '1', '2']);
    expect(next?.[0]).toMatchObject({ lastMessage: 'On it', lastAt: '2026-10-03T00:00:00.000Z' });
    expect(bumpConversation(list, 'nope', sent)).toBe(list);
  });
});

describe('thread', () => {
  const pending = (over: Partial<PendingMessage> = {}): PendingMessage => ({ localId: 'l1', body: 'Reply', createdAt: '2026-10-02T06:00:00.000Z', status: 'sending', clientId: 'c'.repeat(28), ...over });

  it('puts the newest first and pending replies on the school side', () => {
    const items = buildThread([msg({ id: 'a', createdAt: '2026-10-02T04:00:00.000Z' }), msg({ id: 'b', createdAt: '2026-10-02T05:00:00.000Z' })], [pending()]);
    expect(items.map((i) => i.key)).toEqual(['l1', 'b', 'a']);
    expect(items[0]).toMatchObject({ sender: 'school', status: 'sending', localId: 'l1' });
  });

  it('drops a sending reply the server already returned, but keeps failed ones', () => {
    const server = [msg({ id: 's1', sender: 'school', body: 'Reply', createdAt: '2026-10-02T06:00:01.000Z' })];
    expect(buildThread(server, [pending()]).map((i) => i.key)).toEqual(['s1']);
    expect(buildThread(server, [pending({ status: 'failed' })]).map((i) => i.key)).toEqual(['s1', 'l1']);
  });

  it('does not match a parent message with the same text', () => {
    const server = [msg({ id: 'p1', sender: 'parent', body: 'Reply', createdAt: '2026-10-02T06:00:01.000Z' })];
    expect(buildThread(server, [pending()]).map((i) => i.key)).toEqual(['p1', 'l1']);
  });

  it('ignores duplicate server ids', () => {
    expect(buildThread([msg({ id: 'a' }), msg({ id: 'a' })], [])).toHaveLength(1);
  });

  it('adds one day separator after the oldest message of each day', () => {
    const d1 = new Date(2026, 9, 1, 10, 0).toISOString();
    const d2 = new Date(2026, 9, 2, 9, 0).toISOString();
    const d3 = new Date(2026, 9, 2, 11, 0).toISOString();
    const rows = buildRows(buildThread([msg({ id: 'a', createdAt: d1 }), msg({ id: 'b', createdAt: d2 }), msg({ id: 'c', createdAt: d3 })], []));
    expect(rows.map((r) => (r.type === 'day' ? 'day' : r.key))).toEqual(['c', 'b', 'day', 'a', 'day']);
  });
});

describe('dates', () => {
  it('uses the local calendar day', () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 30).toISOString())).toBe('2026-01-05');
  });

  it('labels today, yesterday and other days', () => {
    const now = new Date(2026, 9, 3, 12, 0);
    expect(dayLabel(new Date(2026, 9, 3, 1, 0).toISOString(), now)).toEqual({ kind: 'today' });
    expect(dayLabel(new Date(2026, 9, 2, 23, 0).toISOString(), now)).toEqual({ kind: 'yesterday' });
    expect(dayLabel(new Date(2026, 8, 20, 9, 0).toISOString(), now)).toEqual({ kind: 'date', day: 20, month: 9, year: null });
    expect(dayLabel(new Date(2025, 11, 31, 9, 0).toISOString(), now)).toEqual({ kind: 'date', day: 31, month: 12, year: 2025 });
  });

  it('splits a 12-hour clock', () => {
    expect(clockParts(new Date(2026, 9, 3, 0, 5).toISOString())).toEqual({ hour: 12, minute: '05', pm: false });
    expect(clockParts(new Date(2026, 9, 3, 12, 0).toISOString())).toEqual({ hour: 12, minute: '00', pm: true });
    expect(clockParts(new Date(2026, 9, 3, 15, 45).toISOString())).toEqual({ hour: 3, minute: '45', pm: true });
  });
});
