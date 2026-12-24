import { StyleSheet, View } from 'react-native';

import { ChoiceChip } from '@teacher/components/ui/choice-chip';
import { Text } from '@teacher/components/ui/text';
import { LOCALE_NAMES, useT } from '@teacher/i18n';
import { LANGUAGES, type Language } from '@teacher/lib/prefs';
import { usePrefsStore } from '@teacher/stores/prefs-store';

/**
 * Phone setting, English or Hindi. The whole app changes the moment it is tapped; the choice is remembered on this phone.
 * Reusable anywhere (settings today, onboarding later).
 */
export function LanguagePicker() {
  const t = useT();
  const language = usePrefsStore((s) => s.language);
  const setLanguage = usePrefsStore((s) => s.setLanguage);
  const options: readonly (Language | null)[] = [null, ...LANGUAGES];
  return (
    <View style={styles.section}>
      <Text variant="body" style={styles.title} accessibilityRole="header">
        {t('settings.language.title')}
      </Text>
      <View accessibilityRole="radiogroup" style={styles.row}>
        {options.map((option) => (
          <ChoiceChip
            key={option ?? 'phone'}
            label={option ? LOCALE_NAMES[option] : t('settings.language.phone')}
            selected={language === option}
            onPress={() => setLanguage(option)}
          />
        ))}
      </View>
      <Text variant="caption" style={styles.hint}>
        {t('settings.language.hint')}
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
