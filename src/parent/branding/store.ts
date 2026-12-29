import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { apiClient } from '@parent/api/services';
import { SECURE_STORE_KEYS } from '@parent/constants/storage-keys';
import { SCHOOL } from '@parent/config/school';

import { DEFAULT_BRANDING, parseBranding, parseSaved, toSaved, type Branding } from './rules';

type BrandingState = {
  branding: Branding;
  /** False until the saved copy has been read. The app waits for this so the first frame already has the right colour. */
  hydrated: boolean;
  /** True once a saved or freshly fetched admin branding copy is available. */
  hasLiveBranding: boolean;
  restore: () => Promise<void>;
  /** Asks the server for the school's current logo and colour. Quiet on failure: the saved copy stays. */
  refresh: (force?: boolean) => Promise<void>;
  /** Signed-in parents: takes the colour and logo of the school their children are in, which can differ from the compiled-in school code. */
  refreshForParent: () => Promise<void>;
};

const read = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') return typeof window === 'undefined' ? null : window.localStorage.getItem(SECURE_STORE_KEYS.branding);
    return await SecureStore.getItemAsync(SECURE_STORE_KEYS.branding);
  } catch {
    return null;
  }
};

const write = (raw: string): void => {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') window.localStorage.setItem(SECURE_STORE_KEYS.branding, raw);
      return;
    }
    void SecureStore.setItemAsync(SECURE_STORE_KEYS.branding, raw).catch(() => undefined);
  } catch {
    // Saving is a nicety; the fresh copy still applies for this launch.
  }
};

let restorePromise: Promise<void> | null = null;
let refreshPromise: Promise<void> | null = null;
let lastRefreshAt = 0;
const REFRESH_MIN_INTERVAL_MS = 15_000;

export const useBrandingStore = create<BrandingState>((set, get) => ({
  branding: DEFAULT_BRANDING,
  hydrated: false,
  hasLiveBranding: false,
  restore: async () => {
    if (get().hydrated) return;
    restorePromise ??= (async () => {
      const saved = parseSaved(await read());
      set({ branding: saved ?? DEFAULT_BRANDING, hydrated: true, hasLiveBranding: saved !== null });
    })();
    await restorePromise;
  },
  refresh: async (force = false) => {
    // Many screens ask for branding; one shared fetch is enough. Login and
    // app-return force it so an admin colour change is not held back by the
    // throttle or by one failed (cold-backend) attempt.
    if (refreshPromise) return refreshPromise;
    if (!force && Date.now() - lastRefreshAt < REFRESH_MIN_INTERVAL_MS) return;
    refreshPromise = (async () => {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const data = await apiClient.get<unknown>(
            '/parent/branding',
            { school_code: SCHOOL.code },
            { auth: false },
          );
          // Fresh server copy wins outright: falling back to the cached
          // branding here kept a stale accent alive forever.
          const next = parseBranding(data, DEFAULT_BRANDING);
          lastRefreshAt = Date.now();
          set({ branding: next, hasLiveBranding: true });
          write(toSaved(next));
          return;
        } catch {
          if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
        }
      }
    })().finally(() => {
      refreshPromise = null;
    });
    await refreshPromise;
  },
  refreshForParent: async () => {
    try {
      const data = await apiClient.get<unknown>('/parent/school');
      const next = parseBranding(data, DEFAULT_BRANDING);
      set({ branding: next, hasLiveBranding: true });
      write(toSaved(next));
    } catch {
      // Not signed in yet or offline: keep what we have.
    }
  },
}));

/** Name, initials, logo and colour for this school. Re-renders when the admin's choice arrives. */
export const useSchool = (): Branding => useBrandingStore((s) => s.branding);
