import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

import { SPRING_SNAPPY } from '@teacher/motion/tokens';
import { useTheme } from '@teacher/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_PATH = 'M14 26 L22 34 L36 18';
const CHECK_LENGTH = 40;

/** A circle that pops in, then a tick that draws itself. Respects reduced motion by showing the finished tick. */
export function SuccessCheck({ size = 96 }: { size?: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const pop = useSharedValue(reduced ? 1 : 0);
  const draw = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) return;
    pop.set(withSpring(1, SPRING_SNAPPY));
    draw.set(withDelay(180, withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) })));
  }, [pop, draw, reduced]);

  const circleStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }], opacity: pop.get() }));
  const pathProps = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - draw.get()) }));

  return (
    <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, circleStyle]}>
        <Svg width={size} height={size} viewBox="0 0 50 50">
          <Circle cx="25" cy="25" r="25" fill={colors.goodBg} />
          <Circle cx="25" cy="25" r="19" fill={colors.goodDot} />
          <AnimatedPath
            d={CHECK_PATH}
            stroke="#FFFFFF"
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            strokeDasharray={CHECK_LENGTH}
            animatedProps={pathProps}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}
