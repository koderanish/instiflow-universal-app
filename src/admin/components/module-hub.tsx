import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ADMIN_GROUPS, modulesInGroup, type AdminModule } from '@admin/modules';
import { Card } from '@teacher/components/ui/card';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

export interface HubLink {
  label: string;
  subtitle: string;
  icon: AdminModule['icon'];
  href: Href;
}

/** Grouped module menu — the one full menu. RBAC later filters by permission here. */
export function ModuleHub({
  title,
  subtitle,
  groups,
  links,
  footer,
}: {
  title: string;
  subtitle: string;
  groups?: readonly AdminModule['group'][];
  links?: readonly HubLink[];
  footer?: React.ReactNode;
}) {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const visibleGroups = groups ?? ADMIN_GROUPS;

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="display">{title}</Text>
        <Text variant="caption">{subtitle}</Text>
      </View>

      {links && links.length > 0 ? (
        <Card style={styles.card}>
          {links.map((link, index) => (
            <Pressable
              key={link.label}
              accessibilityRole="button"
              accessibilityLabel={link.label}
              onPress={() => router.push(link.href)}
              style={[styles.row, index > 0 && styles.rowBorder]}
            >
              <Ionicons name={link.icon} size={20} color={colors.accentInk} />
              <View style={styles.rowText}>
                <Text variant="label" numberOfLines={2}>
                  {link.label}
                </Text>
                <Text variant="caption" numberOfLines={2}>
                  {link.subtitle}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
          ))}
        </Card>
      ) : null}

      {visibleGroups.map((group) => {
        const modules = modulesInGroup(group);
        if (modules.length === 0) return null;
        return (
          <View key={group}>
            <Text variant="title" style={styles.groupTitle}>
              {group}
            </Text>
            <Card style={styles.card}>
              {modules.map((module, index) => (
                <Pressable
                  key={module.key}
                  accessibilityRole="button"
                  accessibilityLabel={module.title}
                  onPress={() => router.push(`/admin/(app)/module/${module.key}` as Href)}
                  style={[styles.row, index > 0 && styles.rowBorder]}
                >
                  <Ionicons name={module.icon} size={20} color={colors.accentInk} />
                  <View style={styles.rowText}>
                    <Text variant="label" numberOfLines={2}>
                      {module.title}
                    </Text>
                    <Text variant="caption" numberOfLines={2}>
                      {module.subtitle}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.faint} />
                </Pressable>
              ))}
            </Card>
          </View>
        );
      })}

      {footer}
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { gap: 2, paddingTop: spacing.md, paddingBottom: spacing.lg },
    card: { paddingVertical: spacing.sm, marginBottom: spacing.lg },
    groupTitle: { marginTop: spacing.lg, marginBottom: spacing.md },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
    rowText: { flex: 1, flexShrink: 1, minWidth: 0, gap: 1 },
  });
