import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { CollapsingScreen } from '@teacher/components/collapsing-screen';
import { IconTile, type IconName } from '@teacher/components/icon-tile';
import { AppearancePicker } from '@teacher/components/settings/appearance-picker';
import { LanguagePicker } from '@teacher/components/settings/language-picker';
import { Badge } from '@teacher/components/ui/badge';
import { PushCard } from '@teacher/components/settings/push-card';
import { Text } from '@teacher/components/ui/text';
import { env } from '@teacher/config/env';
import { useLeaveRequests } from '@teacher/features/leave/hooks';
import { useClasses } from '@teacher/features/dashboard/hooks';
import { assignedSummary } from '@teacher/features/classes/roles';
import { countPending } from '@teacher/features/leave/model';
import { useMyDuties } from '@teacher/features/duties/hooks';
import { useT, type TKey } from '@teacher/i18n';
import { PressableScale } from '@teacher/motion/pressable-scale';
import { Reveal } from '@teacher/motion/reveal';
import { canUseTeacherFeature, TEACHER_BUILD, type TeacherFeature } from '@teacher/access';
import { useAuthStore } from '@teacher/stores/auth-store';
import { fonts, radius, spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { version as appVersion } from '../../../../../package.json';

interface LinkRow {
  icon: IconName;
  label: TKey;
  href: Href;
  feature: TeacherFeature;
}

const LINKS: readonly LinkRow[] = [
  { icon: 'qr-code', label: 'settings.gateCheckIn', href: '/teacher/(app)/self-attendance', feature: 'gateCheckIn' },
  { icon: 'notifications', label: 'settings.notifications', href: '/teacher/(app)/notifications', feature: 'notifications' },
  { icon: 'wallet', label: 'settings.myPay', href: '/teacher/(app)/pay', feature: 'pay' },
  { icon: 'help-circle', label: 'settings.help', href: '/teacher/(app)/help', feature: 'help' },
];

/** Me: who you are, how the app looks and speaks, help, and sign out. One short list, nothing nested. */
export default function ProfileScreen() {
  const router = useRouter();
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const logout = useAuthStore((state) => state.logout);
  // Tier-1: logout awaits push-unregister + server revoke — lock the row meanwhile.
  const [loggingOut, setLoggingOut] = useState(false);
  const pendingLeave = countPending(useLeaveRequests(canUseTeacherFeature(user, 'studentLeave')).data);
  const classesQuery = useClasses();
  const assignmentLines = assignedSummary(classesQuery.data ?? []);
  const pendingDuties = (useMyDuties(canUseTeacherFeature(user, 'duties')).data ?? []).filter((d) => d.status === 'assigned').length;

  // Connected to the API: re-fetch the latest profile (GET /api/auth/me) on focus.
  useFocusEffect(
    useCallback(() => {
      void refreshProfile();
    }, [refreshProfile]),
  );

  const confirmLogout = () => {
    Alert.alert(t('settings.logout'), t('settings.logoutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('settings.logout'),
        style: 'destructive',
        // Tier-1 guard: logout awaits push-unregister + server revoke.
        onPress: () => {
          if (loggingOut) return;
          setLoggingOut(true);
          void logout().finally(() => setLoggingOut(false));
        },
      },
    ]);
  };

  if (!user) {
    return null;
  }

  const roleLabel = user.roles.includes('teacher')
    ? t('profile.role.teacher')
    : (user.roles[0]?.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) ??
      t('profile.role.teacher'));
  const department = user.employee?.department ?? null;

  return (
    <CollapsingScreen title={t('profile.title')}>
      <Reveal index={0} style={styles.profileCard}>
        <View style={styles.profileText}>
          <Text style={styles.name} numberOfLines={1}>
            {user.full_name}
          </Text>
          <Text variant="caption">
            {[roleLabel, department].filter(Boolean).join(' · ')}
          </Text>
          {assignmentLines.map((line) => (
            <Text key={line} variant="caption">{line}</Text>
          ))}
        </View>
      </Reveal>

      <Reveal index={1} style={styles.group}>
        {canUseTeacherFeature(user, 'classes') ? (
          <PressableScale accessibilityRole="button" scaleTo={0.985} style={styles.row} onPress={() => router.push('/teacher/(app)/(tabs)')}>
            <IconTile icon="school" size={36} />
            <Text variant="label" style={styles.rowLabel}>{t('dashboard.myClasses')}</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.faint} />
          </PressableScale>
        ) : null}
        {canUseTeacherFeature(user, 'students') ? (
          <>
            <View style={styles.divider} />
            <PressableScale accessibilityRole="button" scaleTo={0.985} style={styles.row} onPress={() => router.push('/teacher/(app)/(tabs)/students')}>
              <IconTile icon="people" size={36} />
              <Text variant="label" style={styles.rowLabel}>{t('dashboard.students')}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </>
        ) : null}
        {canUseTeacherFeature(user, 'schedule') ? (
          <>
            <View style={styles.divider} />
            <PressableScale accessibilityRole="button" scaleTo={0.985} style={styles.row} onPress={() => router.push('/teacher/(app)/(tabs)/schedule')}>
              <IconTile icon="calendar" size={36} />
              <Text variant="label" style={styles.rowLabel}>{t('dashboard.timetable')}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </>
        ) : null}
        <View style={styles.divider} />
        <PressableScale
          accessibilityRole="button"
          scaleTo={0.985}
          style={styles.row}
          onPress={() => router.push('/teacher/(app)/leave')}
        >
          <IconTile icon="document-text" size={36} />
          <Text variant="label" style={styles.rowLabel}>
            {t('leave.myTitle')}
          </Text>
          {canUseTeacherFeature(user, 'studentLeave') && pendingLeave > 0 ? (
            <Badge label={String(pendingLeave)} tone="warning" />
          ) : null}
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
        {canUseTeacherFeature(user, 'duties') ? (
          <>
            <View style={styles.divider} />
            <PressableScale
              accessibilityRole="button"
              scaleTo={0.985}
              style={styles.row}
              onPress={() => router.push('/teacher/(app)/duties')}
            >
          <IconTile icon="clipboard" size={36} />
          <Text variant="label" style={styles.rowLabel}>
            My Duties
          </Text>
              {pendingDuties > 0 ? <Badge label={String(pendingDuties)} tone="warning" /> : null}
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </>
        ) : null}
        {canUseTeacherFeature(user, 'myQr') ? (
          <>
            <View style={styles.divider} />
            <PressableScale
              accessibilityRole="button"
              scaleTo={0.985}
              style={styles.row}
              onPress={() => router.push('/teacher/(app)/my-qr' as Href)}
            >
          <IconTile icon="qr-code" size={36} />
              <Text variant="label" style={styles.rowLabel}>
                My QR
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </>
        ) : null}
        {canUseTeacherFeature(user, 'scanStaff') ? (
          <>
            <View style={styles.divider} />
            <PressableScale
              accessibilityRole="button"
              scaleTo={0.985}
              style={styles.row}
              onPress={() => router.push('/teacher/(app)/scan-staff' as Href)}
            >
              <IconTile icon="scan" size={36} />
              <Text variant="label" style={styles.rowLabel}>
                Scan staff QR
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </>
        ) : null}
        {LINKS.filter((item) => canUseTeacherFeature(user, item.feature)).map((item) => (
          <Fragment key={item.label}>
            <View style={styles.divider} />
            <PressableScale
              accessibilityRole="button"
              scaleTo={0.985}
              style={styles.row}
              onPress={() => router.push(item.href)}
            >
              <IconTile icon={item.icon} size={36} />
              <Text variant="label" style={styles.rowLabel}>
                {t(item.label)}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={colors.faint} />
            </PressableScale>
          </Fragment>
        ))}
      </Reveal>

      <Reveal index={2}>
        <PushCard userId={user.id} />
      </Reveal>

      <Reveal index={3}>
        <AppearancePicker />
      </Reveal>

      <Reveal index={4}>
        <LanguagePicker />
      </Reveal>

      <Reveal index={5} style={styles.group}>
        <PressableScale
          accessibilityRole="button"
          scaleTo={0.985}
          style={styles.row}
          onPress={confirmLogout}
          disabled={loggingOut}
        >
          <IconTile icon="log-out" tone="bad" size={36} />
          <Text variant="label" style={[styles.rowLabel, { color: colors.badFg }]}>
            {loggingOut ? t('settings.loggingOut') : t('settings.logout')}
          </Text>
        </PressableScale>
      </Reveal>

      <Text variant="caption" style={styles.footer}>
        {t('settings.footer', { version: appVersion, env: env.appEnv })} · Build {TEACHER_BUILD}
      </Text>
    </CollapsingScreen>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    profileCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      padding: spacing.lg,
      backgroundColor: colors.card,
      borderRadius: radius.card,
      ...shadow.card,
    },
    profileText: { flex: 1, gap: 2 },
    name: { ...fonts.semibold, fontSize: 20, lineHeight: 26, color: colors.ink },
    group: {
      backgroundColor: colors.card,
      borderRadius: radius.card,
      overflow: 'hidden',
      ...shadow.card,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      minHeight: 56,
    },
    rowLabel: { flex: 1 },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.border,
      marginLeft: spacing.lg + 36 + spacing.md,
    },
    footer: { textAlign: 'center', lineHeight: 18, paddingTop: spacing.sm, paddingBottom: spacing.lg },
  });
