import type { PropsWithChildren } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { enterRise, layoutTransition } from './presets';

/**
 * Wrap a block so it rises in on mount, staggered by `index`. Siblings below glide
 * (instead of jumping) when it grows or shrinks. Only fires on mount, not on refetch.
 */
export function Reveal({ index = 0, style, children }: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  // On web, entering/layout animations position siblings absolutely while they
  // run; with skeleton -> content swaps the transforms can stick, painting
  // cards over neighbours and covering tap targets. Plain flow is correct.
  if (Platform.OS === 'web') {
    return <View style={style}>{children}</View>;
  }
  return (
    <Animated.View entering={enterRise(index)} layout={layoutTransition} style={style}>
      {children}
    </Animated.View>
  );
}
