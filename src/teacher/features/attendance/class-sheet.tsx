import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BottomSheet, Text } from '@teacher/components/ui';
import { useT } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export type ClassOption = { id: number; label: string };

export type ClassSheetProps = {
  visible: boolean;
  options: ClassOption[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onClose: () => void;
};

/** Bottom sheet that lists the teacher's classes; one tap picks and closes. */
export function ClassSheet({ visible, options, selectedId, onSelect, onClose }: ClassSheetProps) {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('attendance.chooseClass')}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.list}>
        {options.map((option) => {
          const selected = option.id === selectedId;
          return (
            <PressableScale
              key={option.id}
              onPress={() => onSelect(option.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              accessibilityLabel={option.label}
              style={[styles.option, selected && styles.optionSelected]}
            >
              <View style={styles.texts}>
                <Text style={styles.label}>{option.label}</Text>
              </View>
              {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.accent} /> : null}
            </PressableScale>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    list: { gap: spacing.sm },
    option: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      borderRadius: radius.lg,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    optionSelected: { borderColor: colors.accent, backgroundColor: colors.accentTint },
    texts: { flex: 1 },
    label: { ...fonts.semibold, fontSize: 16 },
  });
