import { makeClientId } from '@teacher/lib/client-id';
import { parseConversationList, parseMessageCandidates, parseSentMessage, parseStartedConversation, parseThread, type InboxConversation, type InboxMessage, type InboxThread, type MessageCandidate } from '@teacher/features/inbox/rules';
import type { ApiClient } from '../client';

/**
 * Parents inbox — contract of backend PR #22 (teacher-inbox). Teachers see conversations of parents whose children
 * are in their classes; admins see all. All routes need role teacher, admin or super_admin.
 * - GET  /api/teacher/messages                          -> { conversations: [...] }
 * - POST /api/teacher/messages/start { parent_id, student_id?, body, clientId? }
 *                                                        -> { conversation, message }
 * - GET  /api/teacher/messages/:id                      -> { conversation, messages } (oldest first, last 200)
 * - POST /api/teacher/messages/:id { body, clientId? }  -> { message } (201 new, 200 when clientId was already stored)
 * - POST /api/teacher/messages/:id/read                 -> { unread: 0 }
 * 403 = conversation exists but is outside the teacher's classes, 404 = no such conversation.
 */
export function createInboxService(client: ApiClient) {
  return {
    async list(signal?: AbortSignal): Promise<InboxConversation[]> {
      return parseConversationList(await client.get<unknown>('/teacher/messages', undefined, { signal }));
    },

    async get(id: string, signal?: AbortSignal): Promise<InboxThread> {
      const thread = parseThread(await client.get<unknown>(`/teacher/messages/${encodeURIComponent(id)}`, undefined, { signal }));
      if (!thread) throw new Error('Unexpected conversation response');
      return thread;
    },

    async send(id: string, input: { body: string; clientId: string }): Promise<InboxMessage> {
      const message = parseSentMessage(await client.post<unknown>(`/teacher/messages/${encodeURIComponent(id)}`, input));
      if (!message) throw new Error('Unexpected send response');
      return message;
    },

    async markRead(id: string): Promise<void> {
      await client.post<unknown>(`/teacher/messages/${encodeURIComponent(id)}/read`);
    },

    /** GET /api/teacher/messages/candidates — parents this viewer may start a thread with. */
    async candidates(signal?: AbortSignal): Promise<MessageCandidate[]> {
      return parseMessageCandidates(await client.get<unknown>('/teacher/messages/candidates', undefined, { signal }));
    },

    /** Start a school-initiated thread with a parent (parents.id). Teachers are scope-checked server-side. */
    async start(parentId: number, input: { body: string; studentId?: number }): Promise<{ conversation: InboxConversation; message: InboxMessage }> {
      const started = parseStartedConversation(
        await client.post<unknown>('/teacher/messages/start', { parent_id: parentId, student_id: input.studentId ?? null, body: input.body, clientId: makeClientId() }),
      );
      if (!started) throw new Error('Unexpected conversation response');
      return started;
    },
  };
}
