import { StyleSheet, View } from 'react-native';

import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { Text } from '@teacher/components/ui/text';
import { useT, type TKey } from '@teacher/i18n';
import { THEME_MODES, type ThemeMode } from '@teacher/lib/prefs';
import { usePrefsStore } from '@teacher/stores/prefs-store';

const LABELS: Record<ThemeMode, TKey> = {
  system: 'settings.appearance.system',
  light: 'settings.appearance.light',
  dark: 'settings.appearance.dark',
};

/** System, Light or Dark. Applies the moment it is tapped and is remembered on this phone. */
export function AppearancePicker() {
  const t = useT();
  const mode = usePrefsStore((s) => s.themeMode);
  const setMode = usePrefsStore((s) => s.setThemeMode);
  return (
    <View style={styles.section}>
      <Text variant="body" style={styles.title} accessibilityRole="header">
        {t('settings.appearance.title')}
      </Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {THEME_MODES.map((m) => (
          <ChoiceChip key={m} label={t(LABELS[m])} selected={mode === m} onPress={() => setMode(m)} />
        ))}
      </View>
      <Text variant="caption" style={styles.hint}>
        {t('settings.appearance.hint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  title: { fontWeight: '600', fontSize: 17, marginHorizontal: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  hint: { fontSize: 13, lineHeight: 19, paddingHorizontal: 4 },
});
