import { useMemo } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import { useTheme, type Theme } from './provider';

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

/**
 * Themed StyleSheet. Declare the factory once at module level so it stays stable:
 *   const createStyles = (t: Theme) => StyleSheet.create({ card: { backgroundColor: t.colors.card } });
 *   const styles = useStyles(createStyles);
 */
export function useStyles<T extends NamedStyles<T>>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => StyleSheet.create(factory(theme)), [factory, theme]);
}

/** Any value derived from the theme (for example tone colour pairs). Keep the factory at module level. */
export function useThemed<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}
