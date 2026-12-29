import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { fetchObject, fetchRows, formatCount, formatMoney, pickNumber } from '@admin/api';
import { canOpenModule, type IoniconName } from '@admin/modules';
import { hasAnyPermission } from '@shared/auth/permissions';
import { getAvailableRoles } from '@shared/auth/roles';
import { useAuthStore } from '@shared/stores/auth-store';
import { Card } from '@teacher/components/ui/card';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { nowIST } from '@teacher/utils/date-ist';
import { ADMIN_PATHS, moduleHref } from '@admin/navigation';
import { canDisplayAttendanceQr, DISPLAY_QR_PERMISSIONS } from '@staff/lib/attendance-qr';
import { NotificationsBell } from '@shared/notifications/bell';

function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

interface QuickAction {
  label: string;
  icon: IoniconName;
  href: Href;
  permissions: readonly string[];
  /** When set, the action opens a registry module and needs module access. */
  moduleKey?: string;
  /** Display-QR action: Admin/Principal/permission holders only. */
  displayQr?: boolean;
}

const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    label: 'Display Attendance QR',
    icon: 'qr-code-outline',
    href: ADMIN_PATHS.displayQr as Href,
    permissions: DISPLAY_QR_PERMISSIONS,
    displayQr: true,
  },
  {
    label: 'New admission',
    icon: 'person-add-outline',
    href: ADMIN_PATHS.admission as Href,
    permissions: ['students.create', 'admissions.create', 'students.manage'],
  },
  {
    label: 'Collect fees',
    icon: 'cash-outline',
    href: ADMIN_PATHS.collect as Href,
    permissions: ['finance.collect', 'finance.manage', 'finance.edit', 'finance.create'],
  },
  {
    label: 'Leave approvals',
    icon: 'calendar-outline',
    href: moduleHref('leave'),
    permissions: ['staff.leave', 'staff.manage', 'attendance.approve'],
    moduleKey: 'leave',
  },
  {
    label: 'Send update',
    icon: 'megaphone-outline',
    href: ADMIN_PATHS.sendUpdate as Href,
    permissions: ['communication.send', 'communication.manage', 'communication.create', 'communication.edit'],
  },
];

/** Admin Today: whole-school numbers, what needs attention, one-tap work. */
export default function AdminTodayScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const firstName = user?.full_name?.split(' ')[0] ?? 'Admin';
  const schoolName = user?.institution?.name ?? 'Your school';

  const canDashboard = hasAnyPermission(user, [
    'dashboard.view',
    'students.view',
    'finance.view',
    'attendance.view',
    'staff.view',
  ]);
  const dashboard = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: () => fetchObject('/dashboard'),
    enabled: canDashboard,
  });
  const pendingLeave = useQuery({
    queryKey: ['admin', 'leave', 'pending-count'],
    queryFn: () => fetchRows('/leave-requests', { type: 'staff', status: 'pending', limit: 100 }),
    enabled: hasAnyPermission(user, ['staff.leave']),
  });

  const stats = dashboard.data ?? {};
  const fees =
    typeof stats.fees === 'object' && stats.fees !== null
      ? (stats.fees as Record<string, unknown>)
      : {};
  const attendanceToday =
    typeof stats.attendance_today === 'object' && stats.attendance_today !== null
      ? (stats.attendance_today as Record<string, unknown>)
      : {};
  const needsAttention =
    typeof stats.needs_attention === 'object' && stats.needs_attention !== null
      ? (stats.needs_attention as Record<string, unknown>)
      : {};
  const students = pickNumber(stats, ['total_students', 'students', 'student_count']);
  const staff = pickNumber(stats, ['total_staff', 'total_teachers_active', 'total_teachers']);
  const presentToday = pickNumber(attendanceToday, ['total_present']);
  const feesCollected = pickNumber(fees, ['total_collected']);
  const feesPending = pickNumber(fees, ['total_pending']);
  const leavePendingCount =
    pickNumber(needsAttention, ['pending_leave_count']) ??
    (pendingLeave.isPending ? null : (pendingLeave.data?.length ?? 0));

  const allStatCards: {
    label: string;
    value: string;
    icon: IoniconName;
    href: Href;
    permissions: readonly string[];
    moduleKey?: string;
  }[] = [
    {
      label: 'Students',
      permissions: ['students.view'],
      value: formatCount(students),
      icon: 'people-outline',
      href: ADMIN_PATHS.students as Href,
    },
    {
      label: 'Staff',
      permissions: ['staff.view'],
      value: formatCount(staff),
      icon: 'briefcase-outline',
      href: moduleHref('staff'),
      moduleKey: 'staff',
    },
    {
      label: 'Present today',
      permissions: ['attendance.view'],
      value: formatCount(presentToday),
      icon: 'checkmark-circle-outline',
      href: moduleHref('attendance'),
      moduleKey: 'attendance',
    },
    {
      label: 'Fees collected',
      permissions: ['finance.view'],
      value: formatMoney(feesCollected),
      icon: 'wallet-outline',
      href: ADMIN_PATHS.finance as Href,
    },
    {
      label: 'Fees pending',
      permissions: ['finance.view'],
      value: formatMoney(feesPending),
      icon: 'alert-circle-outline',
      href: moduleHref('dues'),
      moduleKey: 'dues',
    },
    {
      label: 'Leave pending',
      permissions: ['staff.leave'],
      value: leavePendingCount === null ? '…' : formatCount(leavePendingCount),
      icon: 'calendar-outline',
      href: moduleHref('leave'),
      moduleKey: 'leave',
    },
  ];

  // A visible card must open: module cards also need module access
  // (permission + bought module), not just the headline permission.
  const statCards = allStatCards.filter(
    (card) =>
      hasAnyPermission(user, card.permissions) &&
      (!card.moduleKey || canOpenModule(user, card.moduleKey)),
  );
  const quickActions = QUICK_ACTIONS.filter(
    (action) =>
      (action.displayQr ? canDisplayAttendanceQr(user) : hasAnyPermission(user, action.permissions)) &&
      (!action.moduleKey || canOpenModule(user, action.moduleKey)),
  );
  const isAdmin = getAvailableRoles(user).includes('admin');

  return (
    <Screen
      refreshing={dashboard.isRefetching || pendingLeave.isRefetching}
      onRefresh={() => {
        void dashboard.refetch();
        void pendingLeave.refetch();
      }}
    >
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <Text variant="caption" numberOfLines={2} style={styles.headerSchool}>
            {schoolName}
          </Text>
          <NotificationsBell color={colors.accentInk} />
        </View>
        <Text variant="display" numberOfLines={2}>
          {greeting(nowIST().hour)}, {firstName}
        </Text>
        {isAdmin ? (
          <Text variant="caption">Whole school, one place.</Text>
        ) : (
          <Text variant="caption">Your modules, as per your access.</Text>
        )}
      </View>

      {dashboard.isError ? (
        <Card style={styles.notice}>
          <Text variant="label">Numbers could not load</Text>
          <Text variant="caption">Pull down to try again. Modules below still work.</Text>
        </Card>
      ) : null}

      <View style={styles.grid}>
        {statCards.map((card) => (
          <Pressable
            key={card.label}
            accessibilityRole="button"
            accessibilityLabel={`${card.label}: ${card.value}`}
            onPress={() => router.push(card.href)}
            style={styles.gridItem}
          >
            <Card style={styles.statCard}>
              <Ionicons name={card.icon} size={22} color={colors.accentInk} />
              <Text
                variant="title"
                tabular
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.7}
                style={styles.statValue}
              >
                {dashboard.isPending && card.label !== 'Leave pending' ? '…' : card.value}
              </Text>
              <Text variant="caption" numberOfLines={2}>
                {card.label}
              </Text>
            </Card>
          </Pressable>
        ))}
      </View>

      {quickActions.length > 0 ? (
        <Text variant="title" style={styles.sectionTitle}>
          Quick work
        </Text>
      ) : null}
      <View style={styles.grid}>
        {quickActions.map((action) => (
          <Pressable
            key={action.label}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            onPress={() => router.push(action.href)}
            style={styles.gridItem}
          >
            <Card style={styles.actionCard}>
              <View style={[styles.actionIcon, { backgroundColor: colors.accentTint }]}>
                <Ionicons name={action.icon} size={22} color={colors.accentInk} />
              </View>
              <Text variant="label" numberOfLines={2} style={styles.actionLabel}>
                {action.label}
              </Text>
            </Card>
          </Pressable>
        ))}
      </View>

      <Text variant="title" style={styles.sectionTitle}>
        Everything else
      </Text>
      <Card style={styles.moduleCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="All modules"
          onPress={() => router.push(ADMIN_PATHS.more as Href)}
          style={styles.moduleRow}
        >
          <Ionicons name="grid-outline" size={20} color={colors.accentInk} />
          <View style={styles.moduleText}>
            <Text variant="label" numberOfLines={1}>
              All modules
            </Text>
            <Text variant="caption" numberOfLines={2}>
              Academics, staff, transport, chat, reports
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </Pressable>
      </Card>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    header: { gap: 2, paddingTop: spacing.md, paddingBottom: spacing.lg },
    headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    headerSchool: { flex: 1, minWidth: 0 },
    notice: { marginBottom: spacing.lg, gap: 2 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
    gridItem: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
    statCard: { gap: 2, minHeight: 104, paddingHorizontal: spacing.lg },
    statValue: { flexShrink: 1 },
    actionCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 72,
      paddingHorizontal: spacing.lg,
    },
    actionLabel: { flex: 1, flexShrink: 1, minWidth: 0 },
    actionIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      flexShrink: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: { marginTop: spacing.xxl, marginBottom: spacing.md },
    moduleCard: { paddingVertical: spacing.sm, marginBottom: spacing.xxl },
    moduleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.md,
    },
    moduleText: { flex: 1, flexShrink: 1, minWidth: 0, gap: 1 },
  });
