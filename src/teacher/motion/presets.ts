import { Platform } from 'react-native';
import { Easing, FadeIn, FadeInDown, FadeOut, FadeOutUp, LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { ENTER_MS, ENTER_OFFSET, EXIT_MS, staggerDelay } from './tokens';

const easeOut = Easing.out(Easing.cubic);

/** Web uses plain flow layout: Reanimated entering/layout transforms can stick and cover neighbours. */
export const IS_WEB = Platform.OS === 'web';
export const layoutTransition = IS_WEB ? undefined : LinearTransition.duration(220);

/** Content rising into place. Pass the item index to stagger siblings. */
export const enterRise = (index = 0) => IS_WEB ? undefined :
  FadeInDown.delay(staggerDelay(index))
    .duration(ENTER_MS)
    .easing(easeOut)
    .withInitialValues({ opacity: 0, transform: [{ translateY: ENTER_OFFSET }] })
    .reduceMotion(ReduceMotion.System);

/** Plain fade, for things that should not travel (overlays, skeleton to content). */
export const enterFade = (index = 0) => IS_WEB ? undefined :
  FadeIn.delay(staggerDelay(index)).duration(ENTER_MS).easing(easeOut).reduceMotion(ReduceMotion.System);

/** Quiet, quick exit that drifts up a little. */
export const exitFade = IS_WEB ? undefined : FadeOut.duration(EXIT_MS).reduceMotion(ReduceMotion.System);
export const exitLift = IS_WEB ? undefined : FadeOutUp.duration(EXIT_MS).reduceMotion(ReduceMotion.System);
