/**
 * Pure logic for the parents inbox: parsing the API, validation, the optimistic thread and day grouping.
 * Contract: PR #22 (teacher inbox) in instiflow-backend, `GET/POST /api/teacher/messages...`.
 */

export const MESSAGE_MAX = 2000;
/** Show the character counter once this few characters are left. */
export const COUNTER_AT = 200;
/** A server copy of a message we are still sending is matched within this window. */
const MATCH_WINDOW_MS = 120_000;

export type Sender = 'parent' | 'school';

export type InboxConversation = {
  id: string;
  studentId: string | null;
  studentName: string | null;
  className: string | null;
  parentName: string;
  lastMessage: string;
  lastAt: string | null;
  unread: number;
};

export type InboxMessage = {
  id: string;
  sender: Sender;
  senderName: string | null;
  body: string;
  createdAt: string;
};

export type InboxThread = { conversation: InboxConversation; messages: InboxMessage[] };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const textOrNull = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
};

const idOf = (value: unknown): string | null => {
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return null;
};

/** One conversation from the API. Anything without an id is dropped (null). */
export const parseConversation = (raw: unknown): InboxConversation | null => {
  if (!isRecord(raw)) return null;
  const id = idOf(raw.id);
  if (!id) return null;
  const unread = typeof raw.unread === 'number' && Number.isFinite(raw.unread) && raw.unread > 0 ? Math.floor(raw.unread) : 0;
  return {
    id,
    studentId: idOf(raw.studentId),
    studentName: textOrNull(raw.studentName),
    className: textOrNull(raw.className),
    parentName: textOrNull(raw.parentName) ?? '',
    lastMessage: typeof raw.lastMessage === 'string' ? raw.lastMessage : '',
    lastAt: textOrNull(raw.lastAt),
    unread,
  };
};

/** `data` of GET /teacher/messages: `{ conversations: [...] }`. Bad entries are skipped. */
export const parseConversationList = (raw: unknown): InboxConversation[] => {
  if (!isRecord(raw) || !Array.isArray(raw.conversations)) return [];
  return raw.conversations.map(parseConversation).filter((c): c is InboxConversation => c !== null);
};

export const parseMessage = (raw: unknown): InboxMessage | null => {
  if (!isRecord(raw)) return null;
  const id = idOf(raw.id);
  const body = typeof raw.body === 'string' ? raw.body : null;
  const createdAt = textOrNull(raw.createdAt);
  if (!id || body === null || !createdAt) return null;
  return { id, sender: raw.sender === 'parent' ? 'parent' : 'school', senderName: textOrNull(raw.senderName), body, createdAt };
};

/** `data` of GET /teacher/messages/:id: `{ conversation, messages }` (oldest first). Null when the conversation is missing. */
export const parseThread = (raw: unknown): InboxThread | null => {
  if (!isRecord(raw)) return null;
  const conversation = parseConversation(raw.conversation);
  if (!conversation) return null;
  const messages = Array.isArray(raw.messages) ? raw.messages.map(parseMessage).filter((m): m is InboxMessage => m !== null) : [];
  return { conversation, messages };
};

/** `data` of POST /teacher/messages/:id: `{ message }`. */
export const parseSentMessage = (raw: unknown): InboxMessage | null => (isRecord(raw) ? parseMessage(raw.message) : null);

/** One parent row from GET /teacher/messages/candidates (same shape as notice targeting). */
export interface MessageCandidate {
  parent_id: number;
  user_id: number;
  name: string;
  phone: string | null;
  children: string | null;
}

/** `data` of GET /teacher/messages/candidates: `{ parents: [...] }`. Bad entries are skipped. */
export const parseMessageCandidates = (raw: unknown): MessageCandidate[] => {
  if (!isRecord(raw) || !Array.isArray(raw.parents)) return [];
  const out: MessageCandidate[] = [];
  for (const row of raw.parents) {
    if (!isRecord(row)) continue;
    const parentId = row.parent_id;
    const userId = row.user_id;
    if (typeof parentId !== 'number' || !Number.isInteger(parentId) || typeof userId !== 'number' || !Number.isInteger(userId)) continue;
    const name = textOrNull(row.name);
    if (!name) continue;
    out.push({ parent_id: parentId, user_id: userId, name, phone: textOrNull(row.phone), children: textOrNull(row.children) });
  }
  return out;
};

/** `data` of POST /teacher/messages/start: `{ conversation, message }`. Null when malformed. */
export const parseStartedConversation = (raw: unknown): { conversation: InboxConversation; message: InboxMessage } | null => {
  if (!isRecord(raw)) return null;
  const conversation = parseConversation(raw.conversation);
  const message = parseMessage(raw.message);
  if (!conversation || !message) return null;
  return { conversation, message };
};

export const totalUnread = (conversations: readonly InboxConversation[]): number => conversations.reduce((sum, c) => sum + c.unread, 0);

/** "Aarav Shah · Class 5A", or whichever half exists. Empty when the school has not linked a student. */
export const contextLine = (c: Pick<InboxConversation, 'studentName' | 'className'>): string => [c.studentName, c.className].filter(Boolean).join(' · ');

/** Badge text: counts above 99 read "99+". */
export const badgeText = (count: number): string => (count > 99 ? '99+' : String(Math.max(0, Math.floor(count))));

export type ValidMessage = { ok: true; body: string } | { ok: false; reason: 'empty' | 'too_long' };

export const validateMessage = (raw: string): ValidMessage => {
  const body = raw.trim();
  if (body.length === 0) return { ok: false, reason: 'empty' };
  if (body.length > MESSAGE_MAX) return { ok: false, reason: 'too_long' };
  return { ok: true, body };
};

/** Characters left, shown only when close to the limit. */
export const remainingChars = (text: string): number | null => {
  const left = MESSAGE_MAX - text.length;
  return left <= COUNTER_AT ? left : null;
};

/* ---------- cache updates (all return new objects) ---------- */

/** Zero the unread count of one conversation in the list cache. */
export const clearListUnread = (list: InboxConversation[] | undefined, id: string): InboxConversation[] | undefined =>
  list?.map((c) => (c.id === id && c.unread !== 0 ? { ...c, unread: 0 } : c));

export const clearThreadUnread = (thread: InboxThread | undefined): InboxThread | undefined =>
  thread && thread.conversation.unread !== 0 ? { ...thread, conversation: { ...thread.conversation, unread: 0 } } : thread;

/** Add a sent message to the cached thread without duplicating it (a poll may have delivered it already). */
export const appendMessage = (thread: InboxThread | undefined, message: InboxMessage): InboxThread | undefined => {
  if (!thread) return thread;
  if (thread.messages.some((m) => m.id === message.id)) return thread;
  return {
    conversation: { ...thread.conversation, lastMessage: message.body, lastAt: message.createdAt },
    messages: [...thread.messages, message],
  };
};

/** Show the new last message on the list row and move that row to the top. */
export const bumpConversation = (list: InboxConversation[] | undefined, id: string, message: InboxMessage): InboxConversation[] | undefined => {
  if (!list) return list;
  const hit = list.find((c) => c.id === id);
  if (!hit) return list;
  return [{ ...hit, lastMessage: message.body, lastAt: message.createdAt }, ...list.filter((c) => c.id !== id)];
};

/* ---------- thread ---------- */

export type PendingStatus = 'sending' | 'failed';

export type PendingMessage = {
  localId: string;
  body: string;
  createdAt: string;
  status: PendingStatus;
  /** Sent with every attempt so the server drops a duplicate if a retry races the first send. */
  clientId: string;
};

export type ThreadItem = {
  key: string;
  body: string;
  sender: Sender;
  senderName: string | null;
  createdAt: string;
  status: 'sent' | PendingStatus;
  /** Set for items that exist only on this phone (sending or failed). */
  localId: string | null;
};

export type ChatRow = { type: 'message'; key: string; item: ThreadItem } | { type: 'day'; key: string; iso: string };

const timeOf = (iso: string): number => {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
};

let localCounter = 0;
export const makeLocalId = (now: number = Date.now()): string => {
  localCounter += 1;
  return `local-${now}-${localCounter}`;
};

/**
 * Server messages plus local pending ones, newest first (the order an inverted list wants).
 * A sending message the server already returned (a poll landed before the send response) is dropped.
 */
export const buildThread = (server: readonly InboxMessage[], pending: readonly PendingMessage[]): ThreadItem[] => {
  const seen = new Set<string>();
  const unique = server.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
  const claimed = new Set<string>();

  const stillLocal = pending.filter((p) => {
    if (p.status !== 'sending') return true;
    const sentAt = timeOf(p.createdAt);
    const twin = unique.find((m) => m.sender === 'school' && !claimed.has(m.id) && m.body.trim() === p.body.trim() && timeOf(m.createdAt) >= sentAt - MATCH_WINDOW_MS);
    if (twin) claimed.add(twin.id);
    return !twin;
  });

  const fromServer: ThreadItem[] = unique.map((m) => ({ key: m.id, body: m.body, sender: m.sender, senderName: m.senderName, createdAt: m.createdAt, status: 'sent', localId: null }));
  const local: ThreadItem[] = stillLocal.map((p) => ({ key: p.localId, body: p.body, sender: 'school', senderName: null, createdAt: p.createdAt, status: p.status, localId: p.localId }));

  return [...fromServer, ...local]
    .map((item, index) => ({ item, index }))
    .sort((a, b) => timeOf(b.item.createdAt) - timeOf(a.item.createdAt) || b.index - a.index)
    .map(({ item }) => item);
};

/** Local calendar day, so "Today" follows the teacher's clock rather than UTC. */
export const dayKey = (iso: string): string => {
  const d = new Date(timeOf(iso));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Day separators go after the oldest message of each day, because the list is inverted. */
export const buildRows = (items: readonly ThreadItem[]): ChatRow[] => {
  const rows: ChatRow[] = [];
  items.forEach((item, i) => {
    rows.push({ type: 'message', key: item.key, item });
    const next = items[i + 1];
    if (!next || dayKey(next.createdAt) !== dayKey(item.createdAt)) rows.push({ type: 'day', key: `day-${dayKey(item.createdAt)}`, iso: item.createdAt });
  });
  return rows;
};

export type DayLabel = { kind: 'today' } | { kind: 'yesterday' } | { kind: 'date'; day: number; month: number; year: number | null };

const dayNumber = (d: Date): number => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

export const dayLabel = (iso: string, now: Date): DayLabel => {
  const d = new Date(timeOf(iso));
  const diff = dayNumber(now) - dayNumber(d);
  if (diff === 0) return { kind: 'today' };
  if (diff === 1) return { kind: 'yesterday' };
  return { kind: 'date', day: d.getDate(), month: d.getMonth() + 1, year: d.getFullYear() === now.getFullYear() ? null : d.getFullYear() };
};

/** 12-hour clock pieces; the screen adds the translated am/pm. */
export const clockParts = (iso: string): { hour: number; minute: string; pm: boolean } => {
  const d = new Date(timeOf(iso));
  const h = d.getHours();
  return { hour: h % 12 === 0 ? 12 : h % 12, minute: String(d.getMinutes()).padStart(2, '0'), pm: h >= 12 };
};
