import { create } from 'zustand';

import type { PushPermission } from './rules';

/**
 * Shared push state for whichever role is signed in. The inbox screen reads
 * this to show a clear, non-blocking line when alerts are off/denied, with
 * a "Turn on notifications" button — the app itself never blocks on push.
 */
export type PushError = 'setup' | 'failed' | null;

interface PushState {
  permission: PushPermission;
  registered: boolean;
  busy: boolean;
  error: PushError;
  /** User+school this state belongs to, so a login switch never shows stale state. */
  ownerKey: string | null;
  set: (patch: Partial<Omit<PushState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const INITIAL = {
  permission: 'unknown' as PushPermission,
  registered: false,
  busy: false,
  error: null as PushError,
  ownerKey: null as string | null,
};

export const useSharedPushStore = create<PushState>((set) => ({
  ...INITIAL,
  set: (patch) => set(patch),
  reset: () => set({ ...INITIAL }),
}));
