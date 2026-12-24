import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { inboxApi } from '@teacher/api/services';
import { queryKeys } from '@teacher/constants/query-keys';
import { makeClientId } from '@teacher/lib/client-id';
import { errorHaptic } from '@teacher/motion/haptics';
import {
  appendMessage,
  bumpConversation,
  buildRows,
  buildThread,
  clearListUnread,
  clearThreadUnread,
  makeLocalId,
  totalUnread,
  validateMessage,
  type InboxConversation,
  type InboxThread,
  type PendingMessage,
} from './rules';

export const POLL_MS = 15_000;
/** The tab badge refreshes a little slower than the screens, and always (not only while one is focused). */
const BADGE_POLL_MS = 30_000;

/** True while the screen using it is the one the teacher is looking at. */
export function useScreenFocused(): boolean {
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  return focused;
}

/** Conversation list, refreshed every 15 seconds while the screen is focused. */
export function useConversations(focused: boolean) {
  return useQuery({
    queryKey: queryKeys.inbox.list,
    queryFn: ({ signal }) => inboxApi.list(signal),
    refetchInterval: focused ? POLL_MS : false,
    refetchIntervalInBackground: false,
  });
}

/** Unread total for the Messages tab badge. Shares the list's cache entry, so it costs no extra request while the inbox is open. */
export function useUnreadInbox(): number {
  const query = useQuery({
    queryKey: queryKeys.inbox.list,
    queryFn: ({ signal }) => inboxApi.list(signal),
    select: totalUnread,
    refetchInterval: BADGE_POLL_MS,
    refetchIntervalInBackground: false,
  });
  return query.data ?? 0;
}

/** Parents this viewer may start a thread with (scope-filtered server-side). */
export function useMessageCandidates(enabled = true) {
  return useQuery({
    queryKey: [...queryKeys.inbox.list, 'candidates'],
    queryFn: ({ signal }) => inboxApi.candidates(signal),
    enabled,
    staleTime: 60_000,
  });
}

/** Start a school-initiated thread with a parent, then refresh the list. Returns the new conversation id. */
export function useStartConversation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { parentId: number; body: string; studentId?: number }) =>
      inboxApi.start(input.parentId, { body: input.body, studentId: input.studentId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.inbox.list });
    },
  });
}

/** Tell the server the teacher has read the conversation, once it is open and something is unread. */
function useMarkRead(id: string, focused: boolean, unread: number) {
  const queryClient = useQueryClient();
  const inFlight = useRef(false);
  useEffect(() => {
    if (!focused || unread <= 0 || inFlight.current) return;
    inFlight.current = true;
    inboxApi
      .markRead(id)
      .then(() => {
        queryClient.setQueryData<InboxThread | undefined>(queryKeys.inbox.thread(id), (old) => clearThreadUnread(old));
        queryClient.setQueryData<InboxConversation[] | undefined>(queryKeys.inbox.list, (old) => clearListUnread(old, id));
      })
      .catch(() => undefined)
      .finally(() => {
        inFlight.current = false;
      });
  }, [id, focused, unread, queryClient]);
}

/** One conversation: server messages, optimistic replies, retry, and which bubbles are new. */
export function useChatThread(id: string) {
  const queryClient = useQueryClient();
  const focused = useScreenFocused();
  const threadKey = queryKeys.inbox.thread(id);
  const query = useQuery({
    queryKey: threadKey,
    queryFn: ({ signal }) => inboxApi.get(id, signal),
    enabled: id !== '',
    refetchInterval: focused ? POLL_MS : false,
    refetchIntervalInBackground: false,
  });
  const [pending, setPending] = useState<PendingMessage[]>([]);
  /** Ids on screen when the conversation first loaded. Only bubbles outside this set animate in. */
  const [baseline, setBaseline] = useState<ReadonlySet<string> | null>(null);

  const data = query.data;
  if (baseline === null && data) setBaseline(new Set(data.messages.map((m) => m.id)));

  useMarkRead(id, focused, data?.conversation.unread ?? 0);

  const items = useMemo(() => buildThread(data?.messages ?? [], pending), [data, pending]);
  const rows = useMemo(() => buildRows(items), [items]);

  const submit = useCallback(
    async (message: PendingMessage) => {
      const { localId, body, clientId } = message;
      try {
        const created = await inboxApi.send(id, { body, clientId });
        queryClient.setQueryData<InboxThread | undefined>(threadKey, (old) => appendMessage(old, created));
        queryClient.setQueryData<InboxConversation[] | undefined>(queryKeys.inbox.list, (old) => bumpConversation(old, id, created));
        setBaseline((prev) => (prev ? new Set(prev).add(created.id) : prev));
        setPending((list) => list.filter((p) => p.localId !== localId));
      } catch {
        errorHaptic();
        setPending((list) => list.map((p) => (p.localId === localId ? { ...p, status: 'failed' } : p)));
      }
    },
    [id, queryClient, threadKey],
  );

  /** Returns true when the text was accepted, so the composer knows to clear. */
  const send = useCallback(
    (raw: string): boolean => {
      const checked = validateMessage(raw);
      if (!checked.ok) return false;
      const message: PendingMessage = { localId: makeLocalId(), body: checked.body, createdAt: new Date().toISOString(), status: 'sending', clientId: makeClientId() };
      setPending((list) => [...list, message]);
      void submit(message);
      return true;
    },
    [submit],
  );

  const retry = useCallback(
    (localId: string) => {
      const target = pending.find((p) => p.localId === localId);
      if (!target || target.status !== 'failed') return;
      setPending((list) => list.map((p) => (p.localId === localId ? { ...p, status: 'sending' } : p)));
      void submit(target);
    },
    [pending, submit],
  );

  const discard = useCallback((localId: string) => {
    setPending((list) => list.filter((p) => p.localId !== localId));
  }, []);

  const isFresh = useCallback((key: string) => baseline !== null && !baseline.has(key), [baseline]);

  return { query, conversation: data?.conversation ?? null, rows, hasMessages: items.length > 0, send, retry, discard, isFresh };
}
