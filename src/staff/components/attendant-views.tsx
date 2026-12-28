import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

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
import { itemsForIdentity, useBoardingQueueStore } from '@staff/features/attendant/boarding-queue';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';
import { useConnectivityStore } from '@teacher/lib/connectivity';

function useAttendantBus() {
  return useQuery({
    queryKey: ['attendant', 'my-bus'],
    queryFn: () => roleDashboardsApi.attendantBus(),
    retry: false,
  });
}

function useAttendantStudents() {
  return useQuery({
    queryKey: ['attendant', 'students'],
    queryFn: () => roleDashboardsApi.attendantStudents(),
    retry: false,
  });
}

function busIds(bus: Row | null | undefined) {
  return {
    busId: pickText(bus, ['bus_id', 'vehicle_id', 'busId', 'vehicleId', 'id']),
    routeId: pickText(bus, ['route_id', 'routeId']),
    tripId: pickText(bus, ['trip_id', 'tripId', 'active_trip_id']),
  };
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

function studentName(row: Row): string {
  return pickText(row, ['full_name', 'student_name', 'name']) ?? 'Student';
}

function studentId(row: Row): string | null {
  return pickText(row, ['student_id', 'id']);
}

function studentStatus(row: Row): string {
  return (pickText(row, ['boarding_status', 'status', 'pickup_status', 'drop_status']) ?? '')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function MyBusView() {
  const bus = useAttendantBus();
  const students = useAttendantStudents();
  const data = bus.data;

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
        <Card style={{ gap: 8 }}>
          <UiRow style={{ justifyContent: 'space-between' }}>
            <AppText variant="title" numberOfLines={2} style={{ flex: 1 }}>
              {pickText(data, [
                'bus_name',
                'vehicle_name',
                'vehicle',
                'bus_number',
                'number',
                'name',
              ]) ?? 'Your bus'}
            </AppText>
            {pickText(data, ['status', 'trip_status']) ? (
              <Chip label={pickText(data, ['status', 'trip_status']) ?? ''} />
            ) : null}
          </UiRow>
          {[
            ['Route', pickText(data, ['route_name', 'route'])],
            ['Driver', pickText(data, ['driver_name', 'driver'])],
            ['Driver mobile', pickText(data, ['driver_phone', 'driver_mobile'])],
            ['Start time', pickText(data, ['start_time', 'startTime'])],
            [
              'Students',
              students.data
                ? String(students.data.length)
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
      )}
    </Screen>
  );
}

export function BusStudentsView() {
  const students = useAttendantStudents();
  return (
    <Screen refreshing={students.isRefetching} onRefresh={() => void students.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Students
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Students on your bus.
      </AppText>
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
      ) : (students.data ?? []).length === 0 ? (
        <NotReadyCard
          title="No students yet"
          message="Students will show here when your bus and route are assigned."
        />
      ) : (
        (students.data ?? []).map((row, index) => (
          <Card
            key={studentId(row) ?? `${studentName(row)}-${index}`}
            style={{ paddingVertical: 14 }}
          >
            <UiRow>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="heading" numberOfLines={2}>
                  {studentName(row)}
                </AppText>
                <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                  {[
                    pickText(row, ['class_name', 'class']),
                    pickText(row, ['section_name', 'section']),
                    pickText(row, ['stop_name', 'stop', 'pickup_stop']),
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Bus student'}
                </AppText>
              </View>
              {studentStatus(row) ? <Chip label={studentStatus(row).replace(/_/g, ' ')} /> : null}
            </UiRow>
          </Card>
        ))
      )}
    </Screen>
  );
}

/**
 * Boarding / drop-off marking. Online marks post straight away; offline (or
 * a network failure) marks go to the identity-bound queue and sync when
 * connection returns. The queue count is always visible — never silent.
 */
export function BoardingView({ mode }: { mode: 'boarded' | 'dropped' }) {
  const user = useAuthStore((state) => state.user);
  const offline = useConnectivityStore((state) => state.offline);
  const bus = useAttendantBus();
  const students = useAttendantStudents();
  const queryClient = useQueryClient();
  const queueItems = useBoardingQueueStore((state) => state.items);
  const hydrate = useBoardingQueueStore((state) => state.hydrate);
  const enqueue = useBoardingQueueStore((state) => state.enqueue);
  const flush = useBoardingQueueStore((state) => state.flush);
  const [markedLocally, setMarkedLocally] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const identity = useMemo(
    () => ({
      userId: String(user?.id ?? ''),
      schoolId: String(user?.institution_id ?? user?.institution?.id ?? ''),
    }),
    [user?.id, user?.institution_id, user?.institution?.id],
  );
  const myQueued = itemsForIdentity(queueItems, identity).filter((item) => item.status === mode);
  const queuedIds = new Set(myQueued.map((item) => item.studentId));

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!offline && identity.userId) {
      void flush(identity).then((result) => {
        if (result.synced > 0) {
          void queryClient.invalidateQueries({ queryKey: ['attendant', 'students'] });
        }
      });
    }
  }, [offline, identity, flush, queryClient]);

  const mark = async (row: Row) => {
    const id = studentId(row);
    if (!id || busyId) return;
    setBusyId(id);
    setError(null);
    const ids = busIds(bus.data);
    const recordedAt = new Date().toISOString();
    const clientId = `${identity.userId}-${id}-${mode}-${recordedAt}`;
    try {
      if (offline) throw new ApiError(0, 'offline', { code: 'network_error' });
      await roleDashboardsApi.postBoarding({
        studentId: id,
        status: mode,
        busId: ids.busId,
        routeId: ids.routeId,
        tripId: ids.tripId,
        clientId,
        recordedAt,
      });
      setMarkedLocally((prev) => ({ ...prev, [id]: true }));
      void queryClient.invalidateQueries({ queryKey: ['attendant', 'students'] });
    } catch (markError) {
      const connectivity =
        markError instanceof ApiError &&
        (markError.isNetworkError || markError.isTimeout || markError.status === 0);
      if (connectivity) {
        await enqueue({
          ...identity,
          busId: ids.busId,
          tripId: ids.tripId,
          routeId: ids.routeId,
          clientId,
          studentId: id,
          studentName: studentName(row),
          status: mode,
          recordedAt,
        });
        setMarkedLocally((prev) => ({ ...prev, [id]: true }));
      } else {
        setError(friendlyError(markError));
      }
    } finally {
      setBusyId(null);
    }
  };

  const title = mode === 'boarded' ? 'Boarding' : 'Drop-off';
  const actionLabel = mode === 'boarded' ? 'On bus' : 'Dropped';
  const doneLabel = mode === 'boarded' ? 'Boarded' : 'Dropped';

  return (
    <Screen
      refreshing={students.isRefetching}
      onRefresh={() => {
        void students.refetch();
        if (!offline) void flush(identity);
      }}
    >
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        {title}
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        {mode === 'boarded'
          ? 'Tap On bus as each student boards.'
          : 'Tap Dropped as each student gets down.'}
      </AppText>

      {myQueued.length > 0 ? (
        <Card>
          <UiRow>
            <IconTile name="cloud-offline" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">
                {myQueued.length} {myQueued.length === 1 ? 'mark' : 'marks'} waiting to sync
              </AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Saved on this phone for your bus. They sync when internet returns.
              </AppText>
            </View>
          </UiRow>
          {!offline ? (
            <View style={{ marginTop: 12 }}>
              <Button label="Sync now" tone="outline" onPress={() => void flush(identity)} />
            </View>
          ) : null}
        </Card>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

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
      ) : (students.data ?? []).length === 0 ? (
        <NotReadyCard
          title="No students yet"
          message="Students will show here when your bus and route are assigned."
        />
      ) : (
        (students.data ?? []).map((row, index) => {
          const id = studentId(row);
          const status = studentStatus(row);
          const done =
            (id !== null && (markedLocally[id] || queuedIds.has(id))) ||
            status === mode ||
            (mode === 'boarded' && status === 'picked_up') ||
            (mode === 'dropped' && status === 'dropped_off');
          return (
            <Card key={id ?? `${studentName(row)}-${index}`} style={{ paddingVertical: 14 }}>
              <UiRow>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="heading" numberOfLines={2}>
                    {studentName(row)}
                  </AppText>
                  <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                    {[
                      pickText(row, ['class_name', 'class']),
                      pickText(row, ['stop_name', 'stop', 'pickup_stop', 'drop_stop']),
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Bus student'}
                  </AppText>
                </View>
                {done ? (
                  <Chip
                    label={queuedIds.has(id ?? '') ? `${doneLabel} · waiting` : doneLabel}
                    tone="good"
                  />
                ) : (
                  <View style={{ width: 112 }}>
                    <Button
                      label={actionLabel}
                      height={48}
                      loading={busyId === id}
                      disabled={!id}
                      onPress={() => void mark(row)}
                    />
                  </View>
                )}
              </UiRow>
            </Card>
          );
        })
      )}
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
  const [type, setType] = useState<string>('safety');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: () => {
      const ids = busIds(bus.data);
      return roleDashboardsApi.reportIncident({
        type,
        description: description.trim(),
        busId: ids.busId,
        routeId: ids.routeId,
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
            isNotFound(mutation.error)
              ? 'Safety reports are not set up yet. Please tell the school office directly.'
              : friendlyError(mutation.error)
          }
        />
      ) : null}
      <SegmentedControl
        options={SAFETY_TYPES.map((entry) => ({ value: entry.value, label: entry.label }))}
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
