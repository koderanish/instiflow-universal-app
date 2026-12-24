import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { optOutKey } from './rules';

/** Whether this teacher switched push alerts off on this phone. Never throws; native only (push is not on the web). */
export async function readOptOut(userId: number): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await SecureStore.getItemAsync(optOutKey(userId))) === '1';
  } catch {
    return false;
  }
}

export async function writeOptOut(userId: number, off: boolean): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    if (off) await SecureStore.setItemAsync(optOutKey(userId), '1');
    else await SecureStore.deleteItemAsync(optOutKey(userId));
  } catch {
    // The choice still holds until the app restarts.
  }
}
