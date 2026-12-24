/**
 * Haptic feedback hooks. `expo-haptics` is not a dependency of this app yet, so these are silent no-ops.
 * Every control already calls them, so installing `expo-haptics` only needs the bodies below filled in
 * (same code as the Parents app's src/motion/haptics.ts). Keep the call sites as they are.
 */

/** Light tick for tabs, toggles and chip selection. */
export const tapHaptic = (): void => undefined;
/** Firmer thud for primary buttons. */
export const pressHaptic = (): void => undefined;
export const successHaptic = (): void => undefined;
export const errorHaptic = (): void => undefined;
