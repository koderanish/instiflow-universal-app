import { usePrefsStore } from '../stores/prefs-store';

import { detectLocale, makeT, type TFunction } from './translate';
import type { Locale } from './types';

/** The language right now, for code that is not a component (stores, services, error mapping). */
export const currentLocale = (): Locale => usePrefsStore.getState().language ?? detectLocale();

export const currentT = (): TFunction => makeT(currentLocale());
