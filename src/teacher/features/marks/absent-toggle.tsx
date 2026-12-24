import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, useTheme } from '@teacher/theme';

export type AbsentToggleProps = {
  on: boolean;
  disabled: boolean;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
};

/** "Absent" switch for one mark. The fill cross-fades between off and on. */
export function AbsentToggle({ on, disabled, label, accessibilityLabel, onPress }: AbsentToggleProps) {
  const { colors } = useTheme();
  const progress = useSharedValue(on ? 1 : 0);

  useEffect(() => {
    progress.set(withTiming(on ? 1 : 0, { duration: 180 }));
  }, [on, progress]);

  const { card, border, warnBg, warnFg } = colors;
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [card, warnBg]),
    borderColor: interpolateColor(progress.get(), [0, 1], [border, warnFg]),
  }));

  return (
    <PressableScale
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={onPress}
    >
      <Animated.View style={[styles.box, box]}>
        <Animated.Text style={[styles.text, { color: on ? warnFg : colors.muted }]}>{label}</Animated.Text>
      </Animated.View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  box: { minWidth: 88, height: 56, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  text: { ...fonts.semibold, fontSize: 14 },
});
