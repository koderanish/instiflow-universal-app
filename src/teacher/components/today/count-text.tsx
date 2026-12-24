import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { enterFade } from '@teacher/motion/presets';
import { fonts, useStyles, type Theme } from '@teacher/theme';

/** Text that fades in again whenever its content changes, so a changing count never just snaps. Digits keep their width. */
export function CountText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const styles = useStyles(createStyles);
  return (
    <Animated.Text key={text} entering={enterFade()} style={[styles.text, style]}>
      {text}
    </Animated.Text>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    text: { ...fonts.medium, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
  });
