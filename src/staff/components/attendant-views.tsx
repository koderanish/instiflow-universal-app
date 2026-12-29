import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { ApiError } from '@staff/api/client';
import { roleDashboardsApi } from '@staff/api/services';
import { pickText, type Row } from '@staff/api/services/role-dashboards.service';
import { Screen } from '@staff/components/screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  ErrorBanner,
  IconTile,
  Loading,
  Row as UiRow,
  SegmentedControl,
  TextField,
} from '@staff/components/ui';
import {
  busCounts,
  busMarksFor,
  combineBusStudentRows,
  defaultDirection,
  groupByStop,
  markLabel,
  searchStudents,
  serverMark,
  stopIdOf,
  stopNameOf,
  studentIdOf,
  studentNameOf,
  type BusDirection,
  type BusMark,
  type BusMarkStatus,
} from '@staff/features/attendant/bus-attendance';
import { itemsForIdentity, useBoardingQueueStore } from '@staff/features/attendant/boarding-queue';
import { dateKey, formatClock } from '@staff/lib/dates';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { PressableScale } from '@staff/motion/pressable-scale';
import { useAuthStore } from '@staff/stores/auth-store';
import { fonts, useTheme } from '@staff/theme';
import { useConnectivityStore } from '@teacher/lib/connectivity';

/** Identity-bound cache keys: a login switch never shows the last attendant's bus. */
function useIdentity() {
  const user = useAuthStore((state) => state.user);
  return useMemo(
    () => ({
      userId: String(user?.id ?? ''),
      schoolId: String(user?.institution_id ?? user?.institution?.id ?? ''),
      name: user?.full_name?.trim() || null,
    }),
    [user?.id, user?.institution_id, user?.institution?.id, user?.full_name],
  );
}

export function useAttendantBus() {
  const { userId, schoolId } = useIdentity();
  return useQuery({
    queryKey: ['attendant', userId, schoolId, 'my-bus'],
    queryFn: () => roleDashboardsApi.attendantBus(),
    retry: false,
    enabled: Boolean(userId),
  });
}

export function useAttendantStudents(direction: BusDirection = 'pickup') {
  const { userId, schoolId } = useIdentity();
  const date = dateKey(new Date());
  return useQuery({
    queryKey: ['attendant', userId, schoolId, 'students', direction, date],
    queryFn: () => roleDashboardsApi.attendantStudents(direction, date),
    retry: false,
    enabled: Boolean(userId),
  });
}

function busIds(bus: Row | null | undefined) {
  return {
    busId: pickText(bus, ['bus_id', 'vehicle_id', 'busId', 'vehicleId', 'id']),
    routeId: pickText(bus, ['route_id', 'routeId']),
    tripId: pickText(bus, ['trip_id', 'tripId', 'active_trip_id']),
  };
}

function busTitle(bus: Row | null | undefined): string {
  return (
    pickText(bus, ['bus_name', 'vehicle_name', 'vehicle', 'bus_number', 'number', 'name']) ??
    'Your bus'
  );
}

function NotReadyCard({ title, message }: { title: string; message: string }) {
  return (
    <Card>
      <UiRow>
        <IconTile name="bus" tone="warn" />
        <View style={{ flex: 1 }}>
          <AppText variant="heading" numberOfLines={2}>
            {title}
          </AppText>
          <AppText variant="caption" style={{ marginTop: 2 }}>
            {message}
          </AppText>
        </View>
      </UiRow>
    </Card>
  );
}

function classLabel(row: Row): string {
  return [pickText(row, ['class_name', 'class']), pickText(row, ['section_name', 'section'])]
    .filter(Boolean)
    .join(' ');
}

function timeLabel(iso: string | null): string {
  if (!iso) return '';
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  return match ? formatClock(`${match[1]}:${match[2]}`) : '';
}

export function MyBusView() {
  const bus = useAttendantBus();
  const students = useAttendantStudents();
  const data = bus.data;
  const direction = defaultDirection(data, new Date());

  return (
    <Screen
      refreshing={bus.isRefetching || students.isRefetching}
      onRefresh={() => {
        void bus.refetch();
        void students.refetch();
      }}
    >
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My Bus
      </AppText>
      {bus.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : bus.isError ? (
        isNotFound(bus.error) ? (
          <NotReadyCard
            title="No bus assigned yet"
            message="Ask the school admin to assign you a bus and route."
          />
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(bus.error)} />
            <Button label="Try again" tone="outline" onPress={() => void bus.refetch()} />
          </View>
        )
      ) : !data ? (
        <NotReadyCard
          title="No bus assigned yet"
          message="Ask the school admin to assign you a bus and route."
        />
      ) : (
        <>
          <Card style={{ gap: 8 }}>
            <UiRow style={{ justifyContent: 'space-between' }}>
              <AppText variant="title" numberOfLines={2} style={{ flex: 1 }}>
                {busTitle(data)}
              </AppText>
              <Chip label={direction === 'pickup' ? 'Morning pickup' : 'Afternoon drop'} />
            </UiRow>
            {[
              ['Route', pickText(data, ['route_name', 'route'])],
              ['Driver', pickText(data, ['driver_name', 'driver'])],
              ['Driver mobile', pickText(data, ['driver_phone', 'driver_mobile'])],
              ['Trip', pickText(data, ['trip_status', 'status'])],
              ['Start time', pickText(data, ['start_time', 'startTime'])],
              [
                'Students',
                students.data
                  ? String(
                      combineBusStudentRows(students.data.students, students.data.stops, 'pickup')
                        .length,
                    )
                  : pickText(data, ['students', 'student_count']),
              ],
            ]
              .filter(([, value]) => value)
              .map(([label, value]) => (
                <UiRow key={label} style={{ justifyContent: 'space-between', gap: 12 }}>
                  <AppText variant="caption">{label}</AppText>
                  <AppText numberOfLines={2} style={{ flex: 1, textAlign: 'right' }}>
                    {value}
                  </AppText>
                </UiRow>
              ))}
          </Card>
          <Button
            label="Bus Attendance"
            icon="checkmark-circle"
            height={60}
            onPress={() => router.push('/staff/boarding')}
          />
          <Button
            label="Emergency Contacts"
            icon="call"
            tone="outline"
            onPress={() => router.push('/staff/emergency-contacts')}
          />
          <Button
            label="Vehicle Issue"
            icon="construct"
            tone="outline"
            onPress={() => router.push('/staff/vehicle-issues')}
          />
          <Button
            label="Safety Report"
            icon="shield"
            tone="outline"
            onPress={() => router.push('/staff/safety-report')}
          />
        </>
      )}
    </Screen>
  );
}

export function BusStudentsView() {
  const students = useAttendantStudents();
  const [query, setQuery] = useState('');
  const rows = searchStudents(
    students.data
      ? combineBusStudentRows(students.data.students, students.data.stops, 'pickup')
      : [],
    query,
  );
  const groups = groupByStop(rows, 'pickup');

  return (
    <Screen refreshing={students.isRefetching} onRefresh={() => void students.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Students
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Only students on your bus, stop by stop.
      </AppText>
      <TextField
        label="Search student"
        value={query}
        onChangeText={setQuery}
        placeholder="Name, class or stop"
        autoCorrect={false}
      />
      {students.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : students.isError ? (
        isNotFound(students.error) ? (
          <NotReadyCard
            title="No students yet"
            message="Students will show here when your bus and route are assigned."
          />
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(students.error)} />
            <Button label="Try again" tone="outline" onPress={() => void students.refetch()} />
          </View>
        )
      ) : rows.length === 0 ? (
        <NotReadyCard
          title={query ? 'No student found' : 'No students yet'}
          message={
            query
              ? 'Try another name, class or stop.'
              : 'Students will show here when your bus and route are assigned.'
          }
        />
      ) : (
        groups.map((group) => (
          <View key={group.stop} style={{ gap: 10 }}>
            <AppText variant="label">
              {group.stop} · {group.students.length}
            </AppText>
            {group.students.map((row, index) => {
              const pickup = serverMark(row, 'pickup');
              const drop = serverMark(row, 'drop');
              return (
                <Card
                  key={studentIdOf(row) ?? `${studentNameOf(row)}-${index}`}
                  style={{ paddingVertical: 14 }}
                >
                  <UiRow>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <AppText variant="heading" numberOfLines={2}>
                        {studentNameOf(row)}
                      </AppText>
                      <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                        {[classLabel(row), stopNameOf(row, 'pickup')].filter(Boolean).join(' · ') ||
                          'Bus student'}
                      </AppText>
                    </View>
                    <View style={{ gap: 6, alignItems: 'flex-end' }}>
                      {pickup ? (
                        <Chip label={`Pickup: ${markLabel(pickup.status, 'pickup')}`} tone="good" />
                      ) : null}
                      {drop ? (
                        <Chip label={`Drop: ${markLabel(drop.status, 'drop')}`} tone="good" />
                      ) : null}
                    </View>
                  </UiRow>
                </Card>
              );
            })}
          </View>
        ))
      )}
    </Screen>
  );
}

const PICKUP_ACTIONS: { status: BusMark['status']; label: string }[] = [
  { status: 'boarded', label: 'Boarded' },
  { status: 'not_boarded', label: 'Not boarded' },
  { status: 'absent', label: 'Absent' },
];

const DROP_ACTIONS: { status: BusMark['status']; label: string }[] = [
  { status: 'dropped', label: 'Dropped' },
  { status: 'not_boarded', label: 'Not on bus' },
  { status: 'absent', label: 'Absent' },
];

/**
 * Bus Attendance — the attendant's first screen. Morning Pickup and
 * afternoon Drop are separate lists with separate marks. One tap per
 * student, big counts, stop-wise groups, search, correct/undo-waiting, and an
 * honest pending-sync badge. Offline marks queue on this phone, bound
 * to this attendant + school + bus + trip, and sync when internet returns.
 */
export function BusAttendancePanel({
  initialDirection,
  showTitle = true,
}: {
  initialDirection?: BusDirection;
  showTitle?: boolean;
}) {
  const { colors } = useTheme();
  const identity = useIdentity();
  const offline = useConnectivityStore((state) => state.offline);
  const bus = useAttendantBus();
  const queryClient = useQueryClient();
  const queueItems = useBoardingQueueStore((state) => state.items);
  const hydrate = useBoardingQueueStore((state) => state.hydrate);
  const enqueue = useBoardingQueueStore((state) => state.enqueue);
  const removeQueued = useBoardingQueueStore((state) => state.remove);
  const flush = useBoardingQueueStore((state) => state.flush);
  const syncing = useBoardingQueueStore((state) => state.syncing);

  const [direction, setDirection] = useState<BusDirection | null>(initialDirection ?? null);
  const [query, setQuery] = useState('');
  const [localMarks, setLocalMarks] = useState<Record<string, BusMark | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const autoDirectionSet = useRef(Boolean(initialDirection));

  const activeDirection = direction ?? defaultDirection(bus.data, new Date());
  const students = useAttendantStudents(activeDirection);

  useEffect(() => {
    if (!autoDirectionSet.current && bus.data) {
      autoDirectionSet.current = true;
      setDirection(defaultDirection(bus.data, new Date()));
    }
  }, [bus.data]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const myQueued = useMemo(() => itemsForIdentity(queueItems, identity), [queueItems, identity]);
  const queuedHere = myQueued.filter((item) => item.direction === activeDirection);
  const failedHere = queuedHere.filter((item) => item.lastError);

  const syncNow = async () => {
    const result = await flush(identity);
    if (result.synced > 0) {
      void queryClient.invalidateQueries({
        queryKey: ['attendant', identity.userId],
      });
    }
    if (result.failed > 0 && !offline) {
      setError('Some marks were not accepted. See the waiting marks below.');
    }
  };

  useEffect(() => {
    if (!offline && identity.userId && myQueued.length > 0) {
      void flush(identity).then((result) => {
        if (result.synced > 0) {
          void queryClient.invalidateQueries({
            queryKey: ['attendant', identity.userId],
          });
        }
      });
    }
    // Flush once when connection returns; queue changes alone must not loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, identity.userId]);

  // One deduped list (flat + stops[] copies, student + route) drives
  // rows, marks and counts, so a duplicated student is shown and
  // counted once and a queued mark lands on that single row.
  const allStudents = useMemo(
    () =>
      students.data
        ? combineBusStudentRows(students.data.students, students.data.stops, activeDirection)
        : [],
    [students.data, activeDirection],
  );

  const marks = useMemo(() => {
    const map = busMarksFor(allStudents, activeDirection, queuedHere);
    for (const [key, mark] of Object.entries(localMarks)) {
      const [dir, id] = key.split(':');
      if (dir !== activeDirection || !id) continue;
      if (mark) map.set(id, mark);
      else map.delete(id);
    }
    return map;
  }, [allStudents, queuedHere, localMarks, activeDirection]);

  const localCounts = busCounts(allStudents, marks, activeDirection);
  const serverCounts = students.data?.counts;
  // With student rows on screen, counts recomputed from the deduped rows
  // win — backend counts computed over duplicated rows (or a day-level
  // not-marked) must not contradict the list. Backend counts are only a
  // fallback for a counts-only payload with no rows.
  const counts =
    allStudents.length === 0 && serverCounts
      ? {
          total: serverCounts.total,
          done: activeDirection === 'pickup' ? serverCounts.boarded : serverCounts.dropped,
          absent: serverCounts.absent,
          notBoarded: serverCounts.notBoarded,
          remaining: serverCounts.remaining,
        }
      : localCounts;
  const visible = searchStudents(allStudents, query);
  const groups = groupByStop(visible, activeDirection);
  const actions = activeDirection === 'pickup' ? PICKUP_ACTIONS : DROP_ACTIONS;

  const sendMark = async (row: Row, status: BusMarkStatus) => {
    const id = studentIdOf(row);
    if (!id || busyId) return;
    const current = marks.get(id);
    if (status !== 'not_marked' && current?.status === status && !current.failed) return;
    setBusyId(id);
    setError(null);
    const ids = busIds(bus.data);
    const recordedAt = new Date().toISOString();
    const clientId = `${identity.userId}-${id}-${activeDirection}-${recordedAt}`;
    const queuedItem = queuedHere.find((item) => item.studentId === id);
    // Undo only works before sync: the backend has no undo status, so a
    // synced mark is corrected with another status, never erased.
    if (status === 'not_marked') {
      if (queuedItem) await removeQueued(queuedItem.key);
      setLocalMarks((prev) => ({
        ...prev,
        [`${activeDirection}:${id}`]: null,
      }));
      void queryClient.invalidateQueries({
        queryKey: ['attendant', identity.userId],
      });
      setBusyId(null);
      return;
    }
    const markStatus: BusMark['status'] = status;
    try {
      if (offline) throw new ApiError(0, 'offline', { code: 'network_error' });
      await roleDashboardsApi.postBoarding({
        studentId: id,
        direction: activeDirection,
        status: markStatus,
        busId: ids.busId,
        routeId: ids.routeId,
        tripId: ids.tripId,
        stopId: stopIdOf(row, activeDirection),
        stopName: stopNameOf(row, activeDirection),
        markedByUserId: identity.userId,
        markedByName: identity.name,
        clientId,
        recordedAt,
      });
      if (queuedItem) await removeQueued(queuedItem.key);
      setLocalMarks((prev) => ({
        ...prev,
        [`${activeDirection}:${id}`]: {
          status: markStatus,
          recordedAt,
          markedByName: identity.name,
          pending: false,
          failed: false,
        },
      }));
      void queryClient.invalidateQueries({
        queryKey: ['attendant', identity.userId],
      });
    } catch (markError) {
      const connectivity =
        markError instanceof ApiError &&
        (markError.isNetworkError || markError.isTimeout || markError.status === 0);
      if (connectivity) {
        await enqueue({
          userId: identity.userId,
          schoolId: identity.schoolId,
          busId: ids.busId,
          tripId: ids.tripId,
          routeId: ids.routeId,
          stopId: stopIdOf(row, activeDirection),
          stopName: stopNameOf(row, activeDirection),
          markedByName: identity.name,
          clientId,
          studentId: id,
          studentName: studentNameOf(row),
          direction: activeDirection,
          status: markStatus,
          recordedAt,
        });
        setLocalMarks((prev) => ({
          ...prev,
          [`${activeDirection}:${id}`]: {
            status: markStatus,
            recordedAt,
            markedByName: identity.name,
            pending: true,
            failed: false,
          },
        }));
      } else {
        setError(friendlyError(markError));
      }
    } finally {
      setBusyId(null);
    }
  };

  const discardFailed = async (key: string, studentId: string) => {
    await removeQueued(key);
    setLocalMarks((prev) => ({
      ...prev,
      [`${activeDirection}:${studentId}`]: null,
    }));
    void queryClient.invalidateQueries({
      queryKey: ['attendant', identity.userId],
    });
  };

  const doneWord = activeDirection === 'pickup' ? 'Boarded' : 'Dropped';

  return (
    <View style={{ gap: 14 }}>
      {showTitle ? (
        <View>
          <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
            Bus Attendance
          </AppText>
          <AppText muted style={{ fontSize: 14, marginTop: 2 }}>
            {bus.data
              ? [
                  busTitle(bus.data),
                  pickText(bus.data, ['route_name', 'route']),
                  pickText(bus.data, ['driver_name', 'driver'])
                    ? `Driver ${pickText(bus.data, ['driver_name', 'driver'])}`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')
              : activeDirection === 'pickup'
                ? 'Morning pickup. Tap Boarded as each student gets on.'
                : 'Afternoon drop. Tap Dropped as each student gets down.'}
          </AppText>
        </View>
      ) : null}

      <SegmentedControl<BusDirection>
        options={[
          { value: 'pickup', label: 'Morning Pickup' },
          { value: 'drop', label: 'Afternoon Drop' },
        ]}
        value={activeDirection}
        onChange={setDirection}
      />

      <Card style={{ paddingVertical: 16 }}>
        <UiRow style={{ justifyContent: 'space-between' }}>
          {[
            { label: 'Total', value: counts.total, color: colors.ink },
            { label: doneWord, value: counts.done, color: colors.goodFg },
            {
              label: 'Remaining',
              value: counts.remaining,
              color: colors.accentInk,
            },
          ].map((tile) => (
            <View key={tile.label} style={{ flex: 1, alignItems: 'center' }}>
              <Text
                style={{
                  fontFamily: fonts.bold,
                  fontSize: 34,
                  lineHeight: 38,
                  color: tile.color,
                }}
              >
                {tile.value}
              </Text>
              <AppText variant="caption">{tile.label}</AppText>
            </View>
          ))}
        </UiRow>
        {counts.absent > 0 || counts.notBoarded > 0 ? (
          <AppText variant="caption" style={{ textAlign: 'center', marginTop: 8 }}>
            {[
              counts.notBoarded
                ? `${counts.notBoarded} ${activeDirection === 'drop' ? 'not on bus' : 'not boarded'}`
                : null,
              counts.absent ? `${counts.absent} absent` : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        ) : null}
        {queuedHere.length > 0 ? (
          <View style={{ alignItems: 'center', marginTop: 10 }}>
            <Chip
              label={`${queuedHere.length} ${queuedHere.length === 1 ? 'mark' : 'marks'} waiting to sync`}
              tone="warn"
              dot
            />
          </View>
        ) : null}
      </Card>

      {queuedHere.length > 0 ? (
        <Card>
          <UiRow>
            <IconTile name="cloud-offline" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">
                {queuedHere.length} {queuedHere.length === 1 ? 'mark' : 'marks'} waiting to sync
              </AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Saved on this phone for your bus. They sync when internet returns.
              </AppText>
            </View>
          </UiRow>
          {failedHere.map((item) => (
            <View key={item.key} style={{ marginTop: 12, gap: 8 }}>
              <AppText variant="caption">
                {item.studentName}: {item.lastError}
              </AppText>
              <UiRow style={{ gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Retry"
                    tone="outline"
                    height={48}
                    loading={syncing}
                    onPress={() => void syncNow()}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    label="Discard"
                    tone="danger"
                    height={48}
                    onPress={() => void discardFailed(item.key, item.studentId)}
                  />
                </View>
              </UiRow>
            </View>
          ))}
          {!offline && failedHere.length === 0 ? (
            <View style={{ marginTop: 12 }}>
              <Button
                label="Sync now"
                tone="outline"
                loading={syncing}
                onPress={() => void syncNow()}
              />
            </View>
          ) : null}
        </Card>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

      <TextField
        label="Search student"
        value={query}
        onChangeText={setQuery}
        placeholder="Name, class or stop"
        autoCorrect={false}
      />

      {students.isLoading || bus.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : students.isError ? (
        isNotFound(students.error) ? (
          <NotReadyCard
            title="No bus assigned yet"
            message="Ask the school admin to assign you a bus, route and students."
          />
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(students.error)} />
            <Button label="Try again" tone="outline" onPress={() => void students.refetch()} />
          </View>
        )
      ) : visible.length === 0 ? (
        <NotReadyCard
          title={query ? 'No student found' : 'No students yet'}
          message={
            query
              ? 'Try another name, class or stop.'
              : 'Students will show here when your bus and route are assigned.'
          }
        />
      ) : (
        groups.map((group) => {
          const groupRemaining = group.students.filter((row) => {
            const id = studentIdOf(row);
            return !id || !marks.has(id);
          }).length;
          return (
            <View key={group.stop} style={{ gap: 10 }}>
              <UiRow style={{ justifyContent: 'space-between' }}>
                <AppText variant="label" style={{ flex: 1 }}>
                  {group.stop}
                </AppText>
                <Chip
                  label={groupRemaining === 0 ? 'Stop done' : `${groupRemaining} remaining`}
                  tone={groupRemaining === 0 ? 'good' : 'warn'}
                />
              </UiRow>
              {group.students.map((row, index) => {
                const id = studentIdOf(row);
                const mark = id ? marks.get(id) : undefined;
                const busy = busyId === id;
                return (
                  <Card
                    key={id ?? `${studentNameOf(row)}-${index}`}
                    style={{ paddingVertical: 14 }}
                  >
                    <UiRow style={{ justifyContent: 'space-between', gap: 10 }}>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppText variant="heading" numberOfLines={2}>
                          {studentNameOf(row)}
                        </AppText>
                        <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                          {[classLabel(row), stopNameOf(row, activeDirection)]
                            .filter(Boolean)
                            .join(' · ') || 'Bus student'}
                        </AppText>
                      </View>
                      {mark ? (
                        <Chip
                          label={[
                            markLabel(mark.status, activeDirection),
                            timeLabel(mark.recordedAt),
                            mark.failed ? 'not sent' : mark.pending ? 'waiting' : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                          tone={mark.failed ? 'bad' : mark.pending ? 'warn' : 'good'}
                        />
                      ) : (
                        <Chip label="Not marked" tone="neutral" />
                      )}
                    </UiRow>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                      {actions.map((action) => {
                        const selected = mark?.status === action.status;
                        const bg = selected
                          ? action.status === 'absent'
                            ? colors.badBg
                            : action.status === 'not_boarded'
                              ? colors.warnBg
                              : colors.accent
                          : colors.card;
                        const fg = selected
                          ? action.status === 'absent'
                            ? colors.badFg
                            : action.status === 'not_boarded'
                              ? colors.warnFg
                              : colors.onAccent
                          : colors.ink;
                        return (
                          <PressableScale
                            key={action.status}
                            accessibilityRole="button"
                            accessibilityLabel={`${action.label} ${studentNameOf(row)}`}
                            accessibilityState={{
                              selected,
                              disabled: !id || busy,
                            }}
                            disabled={!id || busy}
                            onPress={() => void sendMark(row, action.status)}
                            scaleTo={0.97}
                            style={{
                              flex: 1,
                              minHeight: 56,
                              borderRadius: 16,
                              borderWidth: 1.5,
                              borderColor: selected ? 'transparent' : colors.border,
                              backgroundColor: bg,
                              alignItems: 'center',
                              justifyContent: 'center',
                              paddingHorizontal: 4,
                              opacity: busy ? 0.6 : 1,
                            }}
                          >
                            <Text
                              numberOfLines={2}
                              style={{
                                fontFamily: fonts.bold,
                                fontSize: 15,
                                lineHeight: 18,
                                color: fg,
                                textAlign: 'center',
                              }}
                            >
                              {busy && selected ? 'Saving…' : action.label}
                            </Text>
                          </PressableScale>
                        );
                      })}
                    </View>
                    {mark?.pending ? (
                      <View style={{ marginTop: 8 }}>
                        <Button
                          label="Undo waiting mark"
                          tone="outline"
                          height={44}
                          loading={busy}
                          onPress={() => void sendMark(row, 'not_marked')}
                        />
                      </View>
                    ) : null}
                  </Card>
                );
              })}
            </View>
          );
        })
      )}
    </View>
  );
}

/** Boarding / drop-off routes open the same Bus Attendance list on that side. */
export function BoardingView({ mode }: { mode: 'boarded' | 'dropped' }) {
  const students = useAttendantStudents(mode === 'boarded' ? 'pickup' : 'drop');
  const bus = useAttendantBus();
  return (
    <Screen
      refreshing={students.isRefetching || bus.isRefetching}
      onRefresh={() => {
        void students.refetch();
        void bus.refetch();
      }}
    >
      <BusAttendancePanel initialDirection={mode === 'boarded' ? 'pickup' : 'drop'} />
    </Screen>
  );
}

const SAFETY_TYPES = [
  { value: 'safety', label: 'Safety' },
  { value: 'behaviour', label: 'Behaviour' },
  { value: 'bus', label: 'Bus issue' },
  { value: 'other', label: 'Other' },
] as const;

export function SafetyReportView() {
  const bus = useAttendantBus();
  const offline = useConnectivityStore((state) => state.offline);
  const [type, setType] = useState<string>('safety');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: () => {
      if (offline) throw new ApiError(0, 'offline', { code: 'network_error' });
      const ids = busIds(bus.data);
      return roleDashboardsApi.reportIncident({
        type,
        description: description.trim(),
        busId: ids.busId,
        routeId: ids.routeId,
        tripId: ids.tripId,
      });
    },
    onSuccess: () => {
      setSent(true);
      setDescription('');
    },
  });

  return (
    <Screen>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Safety Report
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Tell the school office about a safety problem on the bus.
      </AppText>
      {sent ? (
        <Card>
          <UiRow>
            <IconTile name="checkmark" tone="good" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">Report sent</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                The school office can see it now.
              </AppText>
            </View>
          </UiRow>
        </Card>
      ) : null}
      {mutation.isError ? (
        <ErrorBanner
          message={
            offline
              ? 'No internet. Report not sent. Try again when internet returns, or call the school office.'
              : isNotFound(mutation.error)
                ? 'Safety reports are not set up yet. Please tell the school office directly.'
                : friendlyError(mutation.error)
          }
        />
      ) : null}
      <SegmentedControl
        options={SAFETY_TYPES.map((entry) => ({
          value: entry.value,
          label: entry.label,
        }))}
        value={type}
        onChange={(value) => {
          setType(value);
          setSent(false);
        }}
      />
      <TextField
        label="What happened?"
        value={description}
        onChangeText={setDescription}
        placeholder="Write in short, clear words"
        multiline
      />
      <Button
        label="Send report"
        loading={mutation.isPending}
        disabled={description.trim().length < 3}
        onPress={() => mutation.mutate()}
      />
    </Screen>
  );
}
