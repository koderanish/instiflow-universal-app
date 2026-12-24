import type { PropsWithChildren } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, SlideInDown } from 'react-native-reanimated';

const slideIn = SlideInDown.delay(120).duration(320).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

/** Sticky bottom bar that slides up into place on mount. */
export function SlideUpBar({ style, children }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View entering={slideIn} style={style}>
      {children}
    </Animated.View>
  );
}
