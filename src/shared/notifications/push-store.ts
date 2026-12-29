import { create } from 'zustand';

import type { PushPermission, PushStatus } from './rules';

/**
 * Shared registration state for whichever role is signed in. Presence
 * (app/inbox device) and push (token) are tracked separately: a phone can
 * be "App connected · Push unavailable" and still receive Send Updates in
 * the inbox. The inbox/profile read this and offer Retry.
 */
export type PushError = 'setup' | 'failed' | null;

interface PushState {
  permission: PushPermission;
  /** Push token registered with the backend. */
  registered: boolean;
  /** Presence/inbox device registered (token may be null). */
  presenceRegistered: boolean;
  /**
   * Why presence registration failed, when it did. Presence failures used
   * to be silent (presenceRegistered: false with no reason anywhere), so
   * "App not connected" could not be explained or acted on.
   */
  presenceError: string | null;
  /**
   * Why the last shared-inbox load failed, when it did. Kept in status
   * state so the registration card can surface it even on screens where
   * other data (notices) loaded fine.
   */
  inboxError: string | null;
  pushStatus: PushStatus;
  /** Short reason push is off/unavailable, stored locally too. */
  pushError: string | null;
  busy: boolean;
  error: PushError;
  /** User+school+role this state belongs to, so a login switch never shows stale state. */
  ownerKey: string | null;
  set: (patch: Partial<Omit<PushState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const INITIAL = {
  permission: 'unknown' as PushPermission,
  registered: false,
  presenceRegistered: false,
  presenceError: null as string | null,
  inboxError: null as string | null,
  pushStatus: 'unknown' as PushStatus,
  pushError: null as string | null,
  busy: false,
  error: null as PushError,
  ownerKey: null as string | null,
};

export const useSharedPushStore = create<PushState>((set) => ({
  ...INITIAL,
  set: (patch) => set(patch),
  reset: () => set({ ...INITIAL }),
}));
