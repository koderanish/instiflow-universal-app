import { useEffect, useRef } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { SPRING_SNAPPY } from './tokens';

/**
 * A number that pops (grows a little, then settles) whenever it changes. Runs on the UI thread and
 * restarts cleanly if the value changes again mid-pop. Digits stay the same width.
 */
export function CountPop({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const scale = useSharedValue(1);
  const previous = useRef(value);

  useEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    scale.set(withSequence(withTiming(1.22, { duration: 90 }), withSpring(1, SPRING_SNAPPY)));
  }, [value, scale]);

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return <Animated.Text style={[style, { fontVariant: ['tabular-nums'] }, animated]}>{value}</Animated.Text>;
}
