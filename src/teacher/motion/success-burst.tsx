import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { SPRING_SNAPPY } from './tokens';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_LENGTH = 30;

export type SuccessBurstProps = { size?: number; background: string; foreground: string };

/** A filled circle that springs in, then draws a check mark inside it. Reward moments only. */
export function SuccessBurst({ size = 88, background, foreground }: SuccessBurstProps) {
  const scale = useSharedValue(0.4);
  const draw = useSharedValue(0);

  useEffect(() => {
    scale.set(withSpring(1, SPRING_SNAPPY));
    draw.set(withDelay(160, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) })));
  }, [scale, draw]);

  const circle = useAnimatedStyle(() => ({ opacity: Math.min(1, scale.get() * 1.6), transform: [{ scale: scale.get() }] }));
  const check = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.get()) }));

  return (
    <Animated.View accessibilityElementsHidden importantForAccessibility="no" style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: background }, circle]}>
      <View>
        <Svg width={size * 0.5} height={size * 0.5} viewBox="0 0 32 32">
          <AnimatedPath
            d="M7 17 L13.5 23.5 L25 10"
            stroke={foreground}
            strokeWidth={3.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={CHECK_LENGTH}
            animatedProps={check}
          />
        </Svg>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
});
