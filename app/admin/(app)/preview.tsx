import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { fetchRows, pickText } from '@admin/api';
import {
  groupPreviewMenu,
  PREVIEW_TARGETS,
  previewMenuFor,
  type PreviewTarget,
} from '@admin/preview';
import { usePreviewStore } from '@admin/preview-store';
import { useAuthStore } from '@shared/stores/auth-store';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { ADMIN_PATHS } from '@admin/navigation';

/**
 * Role preview (admin): pick Teacher / Driver / Bus Attendant / Support /
 * a custom role and see exactly the dashboard menu that role gets.
 * Read-only — rows do not open live screens, and the shell keeps navigation
 * here until Exit preview.
 */
export default function RolePreviewScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const preview = usePreviewStore((state) => state.preview);
  const auditRecorded = usePreviewStore((state) => state.auditRecorded);
  const startPreview = usePreviewStore((state) => state.startPreview);
  const exitPreview = usePreviewStore((state) => state.exitPreview);
  const [note, setNote] = useState<string | null>(null);

  const customRoles = useQuery({
    queryKey: ['admin', 'preview', 'roles'],
    queryFn: async () => {
      const rows = await fetchRows('/roles');
      return rows
        .map((row): PreviewTarget | null => {
          const label = pickText(row, ['name', 'label', 'title', 'code']);
          if (!label) return null;
          const permissions =
            row.effective_permissions ??
            row.effectivePermissions ??
            row.permissions ??
            row.permission_keys ??
            row.permissionKeys ??
            [];
          return {
            kind: 'custom' as const,
            label,
            roleCode:
              pickText(row, ['code', 'key', 'role_code', 'roleCode', 'slug', 'type']) ?? label,
            permissions,
            permissionDetails: row.permission_details ?? row.permissionDetails,
            moduleLevels: row.module_levels ?? row.moduleLevels,
          } satisfies PreviewTarget;
        })
        .filter((entry): entry is PreviewTarget => entry !== null);
    },
    retry: false,
  });

  const start = (target: PreviewTarget) => {
    setNote(null);
    startPreview(target, user?.id);
  };

  const exit = () => {
    // Back to the role list on this screen, so checking several roles
    // does not mean reopening Role preview from More every time.
    exitPreview();
    setNote(null);
  };

  if (preview) {
    const groups = groupPreviewMenu(previewMenuFor(preview));
    return (
      <Screen>
        <Card style={[styles.banner, { backgroundColor: colors.accentTint }]}>
          <View style={styles.bannerRow}>
            <Ionicons name="eye-outline" size={20} color={colors.accentInk} />
            <View style={styles.bannerText}>
              <Text variant="label" numberOfLines={2}>
                Preview · {preview.label}
              </Text>
              <Text variant="caption" numberOfLines={3}>
                Read-only. Nothing can be changed in preview.
                {auditRecorded === false ? ' Preview audit is local only for now.' : ''}
              </Text>
            </View>
          </View>
          <Button label="Exit preview" fullWidth onPress={exit} />
        </Card>

        <Text variant="display" numberOfLines={2}>
          {preview.label} dashboard
        </Text>
        <Text variant="caption">Menu this role sees in the app.</Text>

        {note ? (
          <Card style={styles.note}>
            <Text variant="caption">{note}</Text>
          </Card>
        ) : null}

        {groups.length === 0 ? (
          <Card style={styles.card}>
            <Text variant="label" numberOfLines={2}>
              No menu for this role yet
            </Text>
            <Text variant="caption" numberOfLines={3}>
              This role has no app access. Give it permissions to see a menu here.
            </Text>
          </Card>
        ) : (
          groups.map(({ group, items }) => (
            <View key={group}>
              <Text variant="title" style={styles.groupTitle}>
                {group}
              </Text>
              <Card style={styles.card}>
                {items.map((item, index) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    onPress={() =>
                      setNote(`Preview only — ${item.label} does not open in preview.`)
                    }
                    style={[styles.row, index > 0 && styles.rowBorder]}
                  >
                    <Ionicons name={item.icon} size={20} color={colors.accentInk} />
                    <View style={styles.rowText}>
                      <Text variant="label" numberOfLines={2}>
                        {item.label}
                      </Text>
                      <Text variant="caption" numberOfLines={2}>
                        {item.subtitle}
                      </Text>
                    </View>
                    <Ionicons name="lock-closed-outline" size={16} color={colors.faint} />
                  </Pressable>
                ))}
              </Card>
            </View>
          ))
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader
        title="Role preview"
        subtitle="Read-only menu check."
        onBack={() =>
          router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href)
        }
      />
      <View style={styles.header}>
        <Text variant="display">Role preview</Text>
        <Text variant="caption">See the dashboard menu for a role. Preview is read-only.</Text>
      </View>

      <Card style={styles.card}>
        {PREVIEW_TARGETS.map((target, index) => (
          <Pressable
            key={target.kind}
            accessibilityRole="button"
            accessibilityLabel={`Preview ${target.label}`}
            onPress={() => start(target)}
            style={[styles.row, index > 0 && styles.rowBorder]}
          >
            <Ionicons name="eye-outline" size={20} color={colors.accentInk} />
            <View style={styles.rowText}>
              <Text variant="label" numberOfLines={2}>
                {target.label}
              </Text>
              <Text variant="caption" numberOfLines={2}>
                Dashboard menu
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </Pressable>
        ))}
      </Card>

      <Text variant="title" style={styles.groupTitle}>
        Custom roles
      </Text>
      {customRoles.isLoading ? (
        <Card style={styles.card}>
          <Text variant="caption">Loading custom roles…</Text>
        </Card>
      ) : customRoles.isError ? (
        <Card style={styles.card}>
          <Text variant="label" numberOfLines={2}>
            Custom roles could not load
          </Text>
          <Text variant="caption" numberOfLines={3}>
            Built-in role previews above still work.
          </Text>
        </Card>
      ) : (customRoles.data ?? []).length === 0 ? (
        <Card style={styles.card}>
          <Text variant="caption" numberOfLines={3}>
            No custom roles yet. Create one in Staff → Roles on the web panel.
          </Text>
        </Card>
      ) : (
        <Card style={styles.card}>
          {(customRoles.data ?? []).map((target, index) => (
            <Pressable
              key={`${target.roleCode}-${index}`}
              accessibilityRole="button"
              accessibilityLabel={`Preview ${target.label}`}
              onPress={() => start(target)}
              style={[styles.row, index > 0 && styles.rowBorder]}
            >
              <Ionicons name="people-outline" size={20} color={colors.accentInk} />
              <View style={styles.rowText}>
                <Text variant="label" numberOfLines={2}>
                  {target.label}
                </Text>
                <Text variant="caption" numberOfLines={2}>
                  Menu as per its permissions
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </Pressable>
          ))}
        </Card>
      )}

      <Button
        label="Back"
        variant="secondary"
        fullWidth
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.more as Href)
        }
      />
      <View style={styles.footerSpace} />
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { gap: 2, paddingTop: spacing.md, paddingBottom: spacing.lg },
    banner: { gap: spacing.md, marginBottom: spacing.lg },
    bannerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    bannerText: { flex: 1, flexShrink: 1, minWidth: 0, gap: 1 },
    note: { marginTop: spacing.md },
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
    footerSpace: { height: spacing.xxl },
  });
