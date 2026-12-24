import { Image, StyleSheet, Text, View } from 'react-native';

import { useSchool } from '@teacher/branding';
import { fonts, useTheme } from '@teacher/theme';

/** The school's logo, or its letters on a soft accent tile. Uses the school's accent, never a fixed colour. */
export function SchoolMark({ size = 64 }: { size?: number }) {
  const { colors, shadow } = useTheme();
  const school = useSchool();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: size * 0.31, backgroundColor: school.logoUrl ? '#FFFFFF' : colors.accentTint },
        size > 80 && shadow.card,
      ]}
    >
      {school.logoUrl ? (
        <Image source={{ uri: school.logoUrl }} resizeMode="contain" style={{ width: size * 0.78, height: size * 0.78 }} />
      ) : (
        <Text style={[styles.letters, { fontSize: size * 0.36, color: colors.accentInk }]}>{school.shortName}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  letters: { ...fonts.bold },
});
