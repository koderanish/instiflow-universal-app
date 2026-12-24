import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';

import { SECURE_STORE_KEYS } from '@teacher/constants/storage-keys';
import { defaultPrefs, parsePrefs, serializePrefs, type Language, type ThemeMode } from '@teacher/lib/prefs';

type PrefsState = {
  /** False until the saved choices have been read from the phone. */
  hydrated: boolean;
  themeMode: ThemeMode;
  language: Language | null;
  restore: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => void;
  setLanguage: (language: Language | null) => void;
};

const webStorage = (): Storage | null => {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

const read = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') return webStorage()?.getItem(SECURE_STORE_KEYS.prefs) ?? null;
    return await SecureStore.getItemAsync(SECURE_STORE_KEYS.prefs);
  } catch {
    return null;
  }
};

const write = (raw: string): void => {
  if (Platform.OS === 'web') {
    try {
      webStorage()?.setItem(SECURE_STORE_KEYS.prefs, raw);
    } catch {
      // Private browsing: the choice still applies until the page closes.
    }
    return;
  }
  void SecureStore.setItemAsync(SECURE_STORE_KEYS.prefs, raw).catch(() => undefined);
};

/** Appearance and language. Saved on this phone, applied the moment they change. */
export const usePrefsStore = create<PrefsState>((set, get) => {
  const save = () => {
    const { themeMode, language } = get();
    write(serializePrefs({ themeMode, language }));
  };
  return {
    hydrated: false,
    ...defaultPrefs(),
    restore: async () => {
      if (get().hydrated) return;
      const saved = parsePrefs(await read());
      set({ hydrated: true, themeMode: saved.themeMode, language: saved.language });
    },
    setThemeMode: (themeMode) => {
      set({ themeMode });
      save();
    },
    setLanguage: (language) => {
      set({ language });
      save();
    },
  };
});
