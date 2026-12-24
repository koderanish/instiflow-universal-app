import { Modal as RNModal, Pressable, StyleSheet, View } from 'react-native';
import type { PropsWithChildren } from 'react';

import { useT } from '@teacher/i18n';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
}

/** Simple modal-based bottom sheet for pickers and contextual actions. */
export function BottomSheet({ visible, onClose, title, children }: PropsWithChildren<BottomSheetProps>) {
  const styles = useStyles(createStyles);
  const t = useT();
  return (
    <RNModal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable
        style={styles.scrim}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('common.closeSheet')}
      >
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.handle} />
          {title ? (
            <View style={styles.header}>
              <Text variant="title">{title}</Text>
            </View>
          ) : null}
          {children}
        </Pressable>
      </Pressable>
    </RNModal>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    scrim: {
      flex: 1,
      backgroundColor: colors.scrim,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: radius.hero + 4,
      borderTopRightRadius: radius.hero + 4,
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xxl,
      maxHeight: '80%',
    },
    handle: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      marginBottom: spacing.md,
    },
    header: {
      marginBottom: spacing.md,
    },
  });
