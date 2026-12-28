import { Modal as RNModal, Pressable, StyleSheet, View } from 'react-native';
import type { PropsWithChildren } from 'react';

import { useT } from '@teacher/i18n';
import { radius, spacing, useStyles, type Theme } from '@teacher/theme';
import { Text } from './text';

export interface ModalProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
}

/** Centered dialog with scrim tap-to-close and Android back-button support. */
export function Modal({ visible, onClose, title, children }: PropsWithChildren<ModalProps>) {
  const styles = useStyles(createStyles);
  const t = useT();
  return (
    <RNModal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={t('common.closeDialog')}
        />
        <View style={styles.dialog}>
          {title ? (
            <View style={styles.header}>
              <Text variant="title">{title}</Text>
            </View>
          ) : null}
          {children}
        </View>
      </View>
    </RNModal>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    scrim: {
      flex: 1,
      backgroundColor: colors.scrim,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
    },
    dialog: {
      backgroundColor: colors.card,
      borderRadius: radius.hero,
      padding: spacing.xl,
      width: '100%',
      maxWidth: 400,
      ...shadow.card,
    },
    header: {
      marginBottom: spacing.md,
    },
  });
