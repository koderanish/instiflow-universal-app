import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  fetchObject,
  flattenDetailLines,
  fetchRows,
  formatMoney,
  patchRecord,
  pickNumber,
  pickText,
  postRecord,
  putRecord,
  type AdminRecord,
} from '@admin/api';
import type { AdminAction, AdminModule } from '@admin/modules';
import { humanizeValue, rowTitle } from '@admin/format';
import { ADMIN_PATHS } from '@admin/navigation';
import {
  buildStaffCreateBody,
  staffJobById,
  STAFF_JOBS,
  SUPPORT_STAFF_DESIGNATIONS,
} from '@admin/staff-jobs';
import { usePreviewStore } from '@admin/preview-store';
import { busOptions, numericId, routeOptions, vehicleRouteText } from '@admin/route-setup';
import { RouteSetup } from './route-setup';
import { SupportDutyAssign } from './support-duty-assign';
import { dutyStatusLabel, todayDutyRows } from '@admin/support-duties';
import { StudentTransport } from './student-transport';
import { hasPermission } from '@shared/auth/permissions';
import { useAuthStore } from '@shared/stores/auth-store';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { EmptyState } from '@teacher/components/ui/empty-state';
import { ErrorState } from '@teacher/components/ui/error-state';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { SearchInput } from '@teacher/components/ui/search-input';
import { Select } from '@teacher/components/ui/select';
import { SkeletonList } from '@teacher/components/ui/skeleton';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

/** Detail lines first, list-row lines fill gaps — never raw fields. */
function mergeDetailLines(detail: AdminRecord | undefined, row: AdminRecord) {
  const lines = flattenDetailLines(detail);
  const seen = new Set(lines.map((line) => line.label));
  for (const line of flattenDetailLines(row)) {
    if (!seen.has(line.label)) lines.push(line);
  }
  return lines.slice(0, 18);
}

/**
 * One list screen for every Admin module: search, real records, optional
 * create form and record actions (approve/reject etc.). Module differences
 * live in the registry, not in copy-pasted screens.
 */
export function ModuleScreen({ module }: { module: AdminModule }) {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [staffJobId, setStaffJobId] = useState('teacher');
  const [supportDesignation, setSupportDesignation] = useState<string>('Helper');
  const [createLogin, setCreateLogin] = useState(true);
  const [staffRouteId, setStaffRouteId] = useState<string | null>(null);
  const [staffVehicleId, setStaffVehicleId] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const previewActive = usePreviewStore((state) => state.preview !== null);
  const user = useAuthStore((state) => state.user);
  // Student transport is transport.manage only — students.view alone
  // (e.g. a class teacher with office access) never sees or edits it.
  const canManageTransport = hasPermission(user, 'transport.manage');

  const query = useQuery({
    queryKey: ['admin', module.key, module.searchParam ? search.trim() : ''],
    queryFn: () =>
      fetchRows(
        module.listPath ?? '',
        {
          ...(module.fixedQuery ?? {}),
          ...(module.searchParam && search.trim() ? { [module.searchParam]: search.trim() } : {}),
          limit: 100,
        },
        module.rowsKey,
        module.group === 'Finance' ? 60_000 : undefined,
      ),
    enabled: !!module.listPath,
  });

  const rows = useMemo(() => {
    const all =
      module.key === 'support-duties'
        ? todayDutyRows(
            query.data ?? [],
            (() => {
              const now = new Date();
              const pad = (n: number) => String(n).padStart(2, '0');
              return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
            })(),
          )
        : (query.data ?? []);
    if (module.searchParam || !search.trim()) return all;
    const needle = search.trim().toLowerCase();
    return all.filter((row) =>
      Object.values(row).some(
        (value) => typeof value === 'string' && value.toLowerCase().includes(needle),
      ),
    );
  }, [query.data, module.searchParam, search]);

  const staffNeedsVehicleRoute =
    module.key === 'staff' && showCreate && !!staffJobById(staffJobId).needsVehicleRoute;
  const staffRoutes = useQuery({
    queryKey: ['admin', 'staff', 'route-options'],
    queryFn: () => fetchRows('/routes', { limit: 100 }),
    enabled: staffNeedsVehicleRoute,
  });
  const staffBuses = useQuery({
    queryKey: ['admin', 'staff', 'bus-options'],
    queryFn: () => fetchRows('/vehicles', { limit: 100 }),
    enabled: staffNeedsVehicleRoute,
  });

  const detail = useQuery({
    queryKey: ['admin', module.key, 'detail', openId],
    queryFn: async () => {
      try {
        return await fetchObject(
          (module.detailPath ?? '').replace(':id', encodeURIComponent(openId ?? '')),
        );
      } catch {
        // Detail and list return the same row shape; if the detail read
        // fails (cold backend), re-read through the proven list endpoint
        // so Retry actually clears instead of looping on the same error.
        if (!module.listPath) throw new Error('Could not load. Please try again.');
        const list = await fetchRows(module.listPath, { limit: 100 }, module.rowsKey, 60_000);
        const found = list.find((entry) => pickText(entry, ['id']) === openId);
        if (!found) throw new Error('Could not load. Please try again.');
        return found;
      }
    },
    enabled: !!module.detailPath && !!openId && module.key !== 'transport',
    retry: 1,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin', module.key] });

  const createMutation = useMutation({
    mutationFn: async () => {
      if (module.key === 'staff') {
        return postRecord(module.createPath ?? '', buildStaffCreateBody({
          fullName: form.full_name ?? '',
          phone: form.phone ?? '',
          email: form.email ?? '',
          jobId: staffJobId,
          supportDesignation,
          vehicleRoute:
            vehicleRouteText(
              busOptions(staffBuses.data ?? []).find((o) => o.value === staffVehicleId)?.label ?? '',
              routeOptions(staffRoutes.data ?? []).find((o) => o.value === staffRouteId)?.label ?? '',
            ) || (form.assigned_area ?? ''),
          routeId: numericId(staffRouteId),
          vehicleId: numericId(staffVehicleId),
          monthlySalary: form.monthly_salary ?? '',
          createLogin,
        }));
      }
      const body: Record<string, unknown> = {};
      for (const field of module.createFields ?? []) {
        const raw = (form[field.key] ?? '').trim();
        if (!raw) {
          if (field.required) throw new Error(`${field.label} is required.`);
          continue;
        }
        body[field.key] = field.numeric && Number.isFinite(Number(raw)) ? Number(raw) : raw;
      }
      return postRecord(module.createPath ?? '', body);
    },
    onSuccess: async () => {
      setForm({});
      setStaffRouteId(null);
      setStaffVehicleId(null);
      setFormError(null);
      setShowCreate(false);
      await invalidate();
    },
    onError: (error) => setFormError(adminErrorMessage(error)),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ action, row }: { action: AdminAction; row: AdminRecord }) => {
      const id = pickText(row, ['id']);
      if (!id) throw new Error('This record has no id.');
      const path = action.path.replace(':id', encodeURIComponent(id));
      const body = action.body ?? {};
      if (action.method === 'PUT') return putRecord(path, body);
      if (action.method === 'PATCH') return patchRecord(path, body);
      return postRecord(path, body);
    },
    onSuccess: invalidate,
    onError: (error) => Alert.alert('Could not complete', adminErrorMessage(error)),
  });

  const runAction = (action: AdminAction, row: AdminRecord) => {
    if (action.confirm) {
      Alert.alert(action.label, action.confirm, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action.label,
          style: action.danger ? 'destructive' : 'default',
          onPress: () => actionMutation.mutate({ action, row }),
        },
      ]);
      return;
    }
    actionMutation.mutate({ action, row });
  };

  const visibleActions = (row: AdminRecord): AdminAction[] =>
    previewActive
      ? []
      : (module.actions ?? []).filter((action) => {
      if (!action.whenKey || !action.whenValues) return true;
      const value = pickText(row, [action.whenKey])?.toLowerCase();
      return !!value && action.whenValues.some((allowed) => allowed.toLowerCase() === value);
    });

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <AppHeader
        title={module.title}
        subtitle={module.subtitle}
        onBack={() => (router.canGoBack() ? router.back() : router.replace(ADMIN_PATHS.today as Href))}
        right={
          module.createPath && !previewActive ? (
            <Button
              label={showCreate ? 'Close' : (module.createLabel ?? 'Add')}
              size="sm"
              variant={showCreate ? 'secondary' : 'primary'}
              onPress={() => setShowCreate((value) => !value)}
            />
          ) : undefined
        }
      />

      {module.key === 'support-duties' ? (
        <SupportDutyAssign readOnly={previewActive} onAssigned={() => void invalidate()} />
      ) : null}

      <SearchInput value={search} onChangeText={setSearch} placeholder={`Search ${module.title.toLowerCase()}`} />

      {showCreate && module.createPath && !previewActive ? (
        <Card style={styles.createCard}>
          <Text variant="title">{module.createLabel ?? 'Add'}</Text>
          {module.key === 'staff' ? (
            <>
              <Input label="Full name *" value={form.full_name ?? ''} onChangeText={(text) => setForm((prev) => ({ ...prev, full_name: text }))} placeholder="Raju Kumar" autoCapitalize="words" />
              <Input label="Mobile" value={form.phone ?? ''} onChangeText={(text) => setForm((prev) => ({ ...prev, phone: text }))} placeholder="9876543210" keyboardType="phone-pad" />
              <Input label="Email" value={form.email ?? ''} onChangeText={(text) => setForm((prev) => ({ ...prev, email: text }))} placeholder="email@example.com" keyboardType="email-address" autoCapitalize="none" />
              <Text variant="label">Job</Text>
              <View style={styles.chipRow}>
                {STAFF_JOBS.map((job) => (
                  <Pressable key={job.id} accessibilityRole="button" accessibilityLabel={job.label} accessibilityState={{ selected: staffJobId === job.id }} onPress={() => setStaffJobId(job.id)} style={[styles.chip, staffJobId === job.id && { backgroundColor: colors.accent }]}>
                    <Text variant="label" style={staffJobId === job.id ? { color: colors.onAccent } : undefined}>{job.label}</Text>
                  </Pressable>
                ))}
              </View>
              <Text variant="caption">
                {`Auto set: ${staffJobById(staffJobId).category} · ${staffJobById(staffJobId).department} · Access: ${staffJobById(staffJobId).accessSummary}`}
              </Text>
              {staffJobId === 'support_staff' ? (
                <>
                  <Text variant="label">Designation</Text>
                  <View style={styles.chipRow}>
                    {SUPPORT_STAFF_DESIGNATIONS.map((name) => (
                      <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: supportDesignation === name }} onPress={() => setSupportDesignation(name)} style={[styles.chip, supportDesignation === name && { backgroundColor: colors.accent }]}>
                        <Text variant="label" style={supportDesignation === name ? { color: colors.onAccent } : undefined}>{name}</Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}
              {staffJobById(staffJobId).needsVehicleRoute ? (
                <>
                  <Select
                    label="Route"
                    value={staffRouteId}
                    placeholder="Select route"
                    options={routeOptions(staffRoutes.data ?? [])}
                    onSelect={setStaffRouteId}
                  />
                  <Select
                    label="Bus"
                    value={staffVehicleId}
                    placeholder="Select bus"
                    options={busOptions(staffBuses.data ?? [])}
                    onSelect={setStaffVehicleId}
                  />
                  {staffRoutes.isError || staffBuses.isError ? (
                    <Text variant="caption" color="danger">Route / bus list could not load. You can type below, or close and try again.</Text>
                  ) : null}
                  {!staffRouteId && !staffVehicleId ? (
                    <>
                      <Input label="Or type vehicle / route" value={form.assigned_area ?? ''} onChangeText={(text) => setForm((prev) => ({ ...prev, assigned_area: text }))} placeholder="e.g. Bus 3 · Route A" autoCapitalize="words" />
                      <Text variant="caption" color="danger">
                        Pick Route and Bus from the list so bus attendance works. Typed text may not match a bus or route.
                      </Text>
                    </>
                  ) : (
                    <Text variant="caption">Route / bus picked from the list. This links their app to that bus.</Text>
                  )}
                </>
              ) : null}
              <Input label="Monthly salary" value={form.monthly_salary ?? ''} onChangeText={(text) => setForm((prev) => ({ ...prev, monthly_salary: text }))} placeholder="e.g. 15000" keyboardType="numeric" />
              <Pressable accessibilityRole="checkbox" accessibilityLabel="Create login" accessibilityState={{ checked: createLogin }} onPress={() => setCreateLogin((value) => !value)} style={styles.chip}>
                <Text variant="label">{createLogin ? '✓ Create login — invite by email' : 'Create login — invite by email'}</Text>
              </Pressable>
              <Text variant="caption">They set their own password. Access follows the job.</Text>
            </>
          ) : (module.createFields ?? []).map((field) => (
            <Input
              key={field.key}
              label={field.required ? `${field.label} *` : field.label}
              value={form[field.key] ?? ''}
              onChangeText={(text) => setForm((prev) => ({ ...prev, [field.key]: text }))}
              placeholder={field.placeholder}
              keyboardType={field.keyboard ?? 'default'}
              autoCapitalize="words"
            />
          ))}
          {formError ? (
            <Text variant="caption" color="danger">
              {formError}
            </Text>
          ) : null}
          <Button
            label="Save"
            fullWidth
            loading={createMutation.isPending}
            onPress={() => createMutation.mutate()}
          />
        </Card>
      ) : null}

      <View style={styles.list}>
        {query.isPending ? (
          <SkeletonList />
        ) : query.isError ? (
          <ErrorState error={query.error} onRetry={() => void query.refetch()} />
        ) : rows.length === 0 ? (
          <EmptyState title={module.title} message={module.emptyText} icon={module.icon} />
        ) : (
          rows.map((row, index) => {
            const title = rowTitle(row, module.titleKeys, `${module.title} record`);
            const subtitleParts = module.subtitleKeys
              .map((key) => {
                const value = pickText(row, [key]);
                return value ? humanizeValue(value) : null;
              })
              .filter((value, i, arr): value is string => !!value && arr.indexOf(value) === i)
              .slice(0, 3);
            const badgeRaw = module.badgeKeys ? pickText(row, module.badgeKeys) : null;
            const badge =
              module.key === 'support-duties'
                ? dutyStatusLabel(badgeRaw)
                : badgeRaw
                  ? humanizeValue(badgeRaw)
                  : null;
            const amount = module.amountKeys ? pickNumber(row, module.amountKeys) : null;
            const actions = visibleActions(row);
            return (
              <Card key={pickText(row, ['id']) ?? `${title}-${index}`} style={styles.rowCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={title}
                  onPress={() => {
                    const id = pickText(row, ['id']);
                    if (module.rowHref && id) {
                      router.push(module.rowHref.replace(':id', encodeURIComponent(id)) as Href);
                    } else if (module.detailPath && id) {
                      setOpenId((prev) => (prev === id ? null : id));
                    }
                  }}
                >
                <View style={styles.rowTop}>
                  <View style={styles.rowText}>
                    <Text variant="label" numberOfLines={2}>
                      {title}
                    </Text>
                    {subtitleParts.length > 0 ? (
                      <Text variant="caption" numberOfLines={2}>
                        {subtitleParts.join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                  {amount !== null ? (
                    <Text
                      variant="label"
                      tabular
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      style={styles.amount}
                    >
                      {formatMoney(amount)}
                    </Text>
                  ) : badge ? (
                    <View style={[styles.badge, { backgroundColor: colors.accentTint }]}>
                      <Text variant="caption" color="primaryColor" numberOfLines={1}>
                        {badge}
                      </Text>
                    </View>
                  ) : null}
                </View>
                </Pressable>
                {module.key === 'transport' && openId !== null && openId === pickText(row, ['id']) ? (
                  <RouteSetup
                    routeId={openId}
                    readOnly={previewActive}
                    onChanged={() => void invalidate()}
                  />
                ) : module.detailPath && openId !== null && openId === pickText(row, ['id']) ? (
                  detail.isPending ? (
                    <View style={styles.detailBox}>
                      {flattenDetailLines(row).map((line) => (
                        <Text key={line.label} variant="caption">
                          {line.label}: {line.value}
                        </Text>
                      ))}
                      <Text variant="caption">Loading more details…</Text>
                    </View>
                  ) : detail.isError ? (
                    // Never a dead end: the list row already carries the basic
                    // profile, so show that and offer a retry for full details.
                    <View style={styles.detailBox}>
                      {flattenDetailLines(row).map((line) => (
                        <Text key={line.label} variant="caption">
                          {line.label}: {line.value}
                        </Text>
                      ))}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Retry loading profile"
                        onPress={() => void detail.refetch()}
                      >
                        <Text variant="caption">
                          Tap to load more details.
                        </Text>
                      </Pressable>
                    </View>
                  ) : mergeDetailLines(detail.data, row).length === 0 ? (
                    <Text variant="caption">No profile details yet.</Text>
                  ) : (
                    <View style={styles.detailBox}>
                      {mergeDetailLines(detail.data, row).map((line) => (
                        <Text key={line.label} variant="caption">
                          {line.label}: {line.value}
                        </Text>
                      ))}
                    </View>
                  )
                ) : null}
                {module.key === 'students' &&
                canManageTransport &&
                openId !== null &&
                openId === pickText(row, ['id']) ? (
                  <StudentTransport
                    studentId={openId}
                    studentName={title}
                    readOnly={previewActive}
                    onChanged={() => void invalidate()}
                  />
                ) : null}
                {actions.length > 0 ? (
                  <View style={styles.actions}>
                    {actions.map((action) => (
                      <Pressable
                        key={action.key}
                        accessibilityRole="button"
                        accessibilityLabel={`${action.label} ${title}`}
                        disabled={actionMutation.isPending}
                        onPress={() => runAction(action, row)}
                        style={[
                          styles.actionButton,
                          {
                            backgroundColor: action.danger ? colors.badBg : colors.goodBg,
                          },
                        ]}
                      >
                        <Text
                          variant="label"
                          style={{ color: action.danger ? colors.badFg : colors.goodFg }}
                        >
                          {action.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    createCard: { marginTop: spacing.lg, gap: spacing.md },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    list: { marginTop: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl },
    rowCard: { gap: spacing.sm },
    rowTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    rowText: { flex: 1, flexShrink: 1, minWidth: 0, gap: 2 },
    amount: { flexShrink: 1, maxWidth: '45%', textAlign: 'right' },
    badge: {
      flexShrink: 1,
      maxWidth: '45%',
      borderRadius: 999,
      paddingHorizontal: spacing.md,
      paddingVertical: 4,
      borderWidth: 1,
      borderColor: colors.border,
    },
    detailBox: { gap: 2, marginTop: spacing.xs },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
    actionButton: {
      maxWidth: '100%',
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
  });
