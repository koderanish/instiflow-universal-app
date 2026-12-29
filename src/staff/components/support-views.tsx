import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { ApiError } from '@staff/api/client';
import { roleDashboardsApi } from '@staff/api/services';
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
  actionLabel,
  actionStatus,
  canComplete,
  dutyActions,
  parseSupportDuties,
  photoTooLarge,
  priorityLabel,
  splitDuties,
  statusLabel,
  type DutyAction,
  type SupportDuty,
} from '@staff/features/support/support-duties';
import {
  dutyItemsForIdentity,
  useSupportQueueStore,
} from '@staff/features/support/support-queue';
import { dateKey, formatClock } from '@staff/lib/dates';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { supportDesignationLabel } from '@shared/auth/roles';
import { useAuthStore } from '@staff/stores/auth-store';
import { useConnectivityStore } from '@teacher/lib/connectivity';

/**
 * Support Staff screens: today's duties first, with Start / Mark done /
 * Problem, photo proof when the duty asks for it, and an honest offline
 * queue. No office, finance, staff or transport controls live here.
 */

function useIdentity() {
  const user = useAuthStore((state) => state.user);
  return useMemo(
    () => ({
      userId: String(user?.id ?? ''),
      schoolId: String(user?.institution_id ?? user?.institution?.id ?? ''),
    }),
    [user?.id, user?.institution_id, user?.institution?.id],
  );
}

export const supportDutiesKey = (userId: string, schoolId: string) =>
  ['support', userId, schoolId, 'duties'] as const;

function useSupportDuties() {
  const identity = useIdentity();
  return useQuery({
    queryKey: supportDutiesKey(identity.userId, identity.schoolId),
    queryFn: async () => parseSupportDuties(await roleDashboardsApi.supportTasks()),
    retry: false,
    enabled: !!identity.userId,
  });
}

/** Flush queued offline updates when internet returns. */
function useQueueSync() {
  const identity = useIdentity();
  const offline = useConnectivityStore((state) => state.offline);
  const items = useSupportQueueStore((state) => state.items);
  const hydrate = useSupportQueueStore((state) => state.hydrate);
  const flush = useSupportQueueStore((state) => state.flush);
  const queryClient = useQueryClient();
  const mine = useMemo(() => dutyItemsForIdentity(items, identity), [items, identity]);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (offline || !identity.userId || mine.length === 0) return;
    void flush(identity).then((result) => {
      if (result.synced > 0) {
        void queryClient.invalidateQueries({
          queryKey: supportDutiesKey(identity.userId, identity.schoolId),
        });
      }
    });
  }, [offline, identity, mine.length, flush, queryClient]);

  return mine;
}

function isConnectivityFailure(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.isNetworkError || error.isTimeout || error.status === 0)
  );
}

function timeLine(duty: SupportDuty): string | null {
  const start = duty.startTime ? formatClock(duty.startTime) : '';
  const end = duty.endTime ? formatClock(duty.endTime) : '';
  if (start && end) return `${start} – ${end}`;
  return start || end || null;
}

function dateLine(date: string | null): string | null {
  if (!date) return null;
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

interface PhotoState {
  uri: string;
  base64: string;
}

function DutyCard({
  duty,
  queuedActions,
  showDate,
}: {
  duty: SupportDuty;
  queuedActions: readonly DutyAction[];
  showDate?: boolean;
}) {
  const identity = useIdentity();
  const offline = useConnectivityStore((state) => state.offline);
  const enqueue = useSupportQueueStore((state) => state.enqueue);
  const queryClient = useQueryClient();
  const [busyAction, setBusyAction] = useState<DutyAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [showNote, setShowNote] = useState(false);
  const [photo, setPhoto] = useState<PhotoState | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [takingPhoto, setTakingPhoto] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);

  // A queued offline update is the latest truth on this phone until it syncs.
  const lastQueued = queuedActions[queuedActions.length - 1];
  const shownStatus = lastQueued ? actionStatus(lastQueued) : duty.status;
  const shownDuty: SupportDuty = { ...duty, status: shownStatus };
  const actions = dutyActions(shownStatus);
  const priority = priorityLabel(duty.priority);
  const needsPhoto = duty.photoRequired && !duty.photoUrl && !photo;
  const completeReady = canComplete(shownDuty, !!photo);

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: supportDutiesKey(identity.userId, identity.schoolId),
    });

  const run = async (action: DutyAction) => {
    if (busyAction) return; // duplicate tap guard
    if (action === 'blocked' && !showNote) {
      setShowNote(true);
      return;
    }
    if (action === 'complete' && !completeReady) {
      setError('Take a photo first. This duty needs photo proof.');
      return;
    }
    const recordedAt = new Date().toISOString();
    const clientId = `${identity.userId}-${duty.id}-${action}-${recordedAt}`;
    setBusyAction(action);
    setError(null);
    try {
      if (offline) {
        if (action === 'complete' && photo) {
          // A photo cannot be saved safely offline; say so, keep it on screen.
          setError(
            'No internet. Photo is not saved yet. Keep this screen open and tap Mark done when internet returns.',
          );
          return;
        }
        await enqueue({
          userId: identity.userId,
          schoolId: identity.schoolId,
          dutyId: duty.id,
          dutyTitle: duty.title,
          action,
          note: action === 'blocked' ? note : null,
          recordedAt,
        });
        setShowNote(false);
        setNote('');
        return;
      }
      if (action === 'complete' && photoTooLarge(photo?.base64)) {
        setError('Photo is too large to send. Take the photo again, a little farther away.');
        return;
      }
      await roleDashboardsApi.updateTaskStatus(duty.id, actionStatus(action), {
        reason: action === 'blocked' ? note : null,
        photoBase64: action === 'complete' ? photo?.base64 : null,
        clientMutationId: clientId,
      });
      setPhoto(null);
      setShowNote(false);
      setNote('');
      await refresh();
    } catch (err) {
      if (isConnectivityFailure(err) && !(action === 'complete' && photo)) {
        await enqueue({
          userId: identity.userId,
          schoolId: identity.schoolId,
          dutyId: duty.id,
          dutyTitle: duty.title,
          action,
          note: action === 'blocked' ? note : null,
          recordedAt,
        });
        setShowNote(false);
        setNote('');
      } else if (isNotFound(err)) {
        setError('Duty update is not set up yet. Please tell the school office.');
      } else {
        setError(friendlyError(err));
      }
    } finally {
      setBusyAction(null);
    }
  };

  const openCamera = async () => {
    setError(null);
    if (Platform.OS === 'web') {
      setError('Photo proof needs the phone app camera.');
      return;
    }
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        setError('Camera permission is needed for photo proof. Allow it in Settings.');
        return;
      }
    }
    setCameraOpen(true);
  };

  const takePhoto = async () => {
    if (takingPhoto || !cameraRef.current) return;
    setTakingPhoto(true);
    try {
      const picture = await cameraRef.current.takePictureAsync({
        base64: true,
        quality: 0.35,
      });
      if (picture?.uri && picture.base64) {
        setPhoto({ uri: picture.uri, base64: picture.base64 });
        setCameraOpen(false);
        setError(null);
      } else {
        setError('Photo could not be taken. Please try again.');
      }
    } catch {
      setError('Photo could not be taken. Please try again.');
    } finally {
      setTakingPhoto(false);
    }
  };

  return (
    <Card style={{ paddingVertical: 14, gap: 10 }}>
      <UiRow>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="heading" numberOfLines={2}>
            {duty.title}
          </AppText>
          <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
            {[
              duty.location,
              showDate ? dateLine(duty.date) : null,
              timeLine(duty),
              duty.photoRequired ? 'Photo needed' : null,
            ]
              .filter(Boolean)
              .join(' · ') || 'Assigned work'}
          </AppText>
        </View>
        <View style={{ gap: 6, alignItems: 'flex-end' }}>
          <Chip
            label={statusLabel(shownStatus)}
            tone={
              shownStatus === 'completed'
                ? 'good'
                : shownStatus === 'blocked'
                  ? 'bad'
                  : shownStatus === 'in_progress'
                    ? 'accent'
                    : 'warn'
            }
          />
          {priority ? <Chip label={priority} tone={duty.priority === 'urgent' || duty.priority === 'high' ? 'bad' : 'neutral'} /> : null}
        </View>
      </UiRow>

      {duty.instructions ? (
        <AppText muted style={{ fontSize: 14 }}>
          {duty.instructions}
        </AppText>
      ) : null}
      {shownStatus === 'blocked' && duty.note ? (
        <AppText variant="caption">Problem: {duty.note}</AppText>
      ) : null}
      {queuedActions.length > 0 ? (
        <AppText variant="caption">
          Saved on this phone. Will send when internet returns.
        </AppText>
      ) : null}
      {error ? <ErrorBanner message={error} /> : null}

      {duty.photoUrl && !photo ? (
        <Image
          source={{ uri: duty.photoUrl }}
          style={{ width: '100%', height: 160, borderRadius: 16 }}
          resizeMode="cover"
          accessibilityLabel="Saved photo proof"
        />
      ) : null}
      {photo ? (
        <View style={{ gap: 8 }}>
          <Image
            source={{ uri: photo.uri }}
            style={{ width: '100%', height: 180, borderRadius: 16 }}
            resizeMode="cover"
            accessibilityLabel="Photo proof taken"
          />
          <AppText variant="caption">Photo ready. It sends when you tap Mark done.</AppText>
          <Button label="Take photo again" tone="outline" height={48} onPress={() => void openCamera()} />
        </View>
      ) : null}

      {cameraOpen ? (
        <View style={{ gap: 8 }}>
          <CameraView ref={cameraRef} facing="back" style={{ width: '100%', height: 280, borderRadius: 16, overflow: 'hidden' }} />
          <Button label="Take photo" icon="camera" height={52} loading={takingPhoto} onPress={() => void takePhoto()} />
          <Button label="Cancel" tone="outline" height={48} onPress={() => setCameraOpen(false)} />
        </View>
      ) : null}

      {showNote && actions.includes('blocked') ? (
        <View style={{ gap: 8 }}>
          <TextField
            label="What is the problem?"
            value={note}
            onChangeText={setNote}
            placeholder="Water tap is broken, material is finished..."
            multiline
          />
          <Button
            label="Send problem"
            tone="outline"
            height={52}
            loading={busyAction === 'blocked'}
            disabled={note.trim().length < 3 || !!busyAction}
            onPress={() => void run('blocked')}
          />
          <Button label="Cancel" tone="outline" height={48} onPress={() => setShowNote(false)} />
        </View>
      ) : null}

      {actions.length > 0 && !showNote ? (
        <View style={{ gap: 8 }}>
          {actions.includes('complete') && duty.photoRequired && !cameraOpen ? (
            <Button
              label={photo ? 'Photo taken' : 'Take photo proof'}
              icon="camera-outline"
              tone="outline"
              height={52}
              disabled={!!photo || !!busyAction}
              onPress={() => void openCamera()}
            />
          ) : null}
          {actions.map((action) => (
            <Button
              key={action}
              label={actionLabel(action, shownStatus)}
              tone={action === 'blocked' ? 'outline' : 'primary'}
              height={52}
              loading={busyAction === action}
              disabled={!!busyAction || (action === 'complete' && needsPhoto)}
              onPress={() => void run(action)}
            />
          ))}
          {actions.includes('complete') && needsPhoto ? (
            <AppText variant="caption">Take a photo first, then Mark done will open.</AppText>
          ) : null}
        </View>
      ) : null}
    </Card>
  );
}

function EmptyCard({ title, message }: { title: string; message: string }) {
  return (
    <Card>
      <UiRow>
        <IconTile name="clipboard" tone="warn" />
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

/** Today's duties panel for the Support home. */
export function SupportTodayPanel() {
  const duties = useSupportDuties();
  const queued = useQueueSync();
  const split = useMemo(
    () => splitDuties(duties.data ?? [], dateKey(new Date())),
    [duties.data],
  );
  const queuedByDuty = useMemo(() => {
    const map = new Map<string, DutyAction[]>();
    for (const item of queued) {
      map.set(item.dutyId, [...(map.get(item.dutyId) ?? []), item.action]);
    }
    return map;
  }, [queued]);

  if (duties.isLoading) {
    return (
      <Card>
        <Loading />
      </Card>
    );
  }
  if (duties.isError) {
    return (
      <View style={{ gap: 12 }}>
        <ErrorBanner
          message={
            isNotFound(duties.error)
              ? 'Duties are not set up yet. Please tell the school office.'
              : friendlyError(duties.error)
          }
        />
        <Button label="Try again" tone="outline" onPress={() => void duties.refetch()} />
      </View>
    );
  }
  if (split.today.length === 0) {
    return (
      <EmptyCard
        title="No duties for today"
        message="New work assigned to you will show here."
      />
    );
  }
  return (
    <View style={{ gap: 12 }}>
      {split.today.map((duty) => (
        <DutyCard key={duty.id} duty={duty} queuedActions={queuedByDuty.get(duty.id) ?? []} />
      ))}
    </View>
  );
}

type DutyTab = 'today' | 'history';

/** Full duties screen: today, coming days, and past work. */
export function SupportDutiesView() {
  const user = useAuthStore((state) => state.user);
  const duties = useSupportDuties();
  const queued = useQueueSync();
  const [tab, setTab] = useState<DutyTab>('today');
  const split = useMemo(
    () => splitDuties(duties.data ?? [], dateKey(new Date())),
    [duties.data],
  );
  const queuedByDuty = useMemo(() => {
    const map = new Map<string, DutyAction[]>();
    for (const item of queued) {
      map.set(item.dutyId, [...(map.get(item.dutyId) ?? []), item.action]);
    }
    return map;
  }, [queued]);
  const doneToday = split.today.filter((duty) => duty.status === 'completed').length;

  return (
    <Screen refreshing={duties.isRefetching} onRefresh={() => void duties.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My Duties
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        {supportDesignationLabel(user)} · work assigned to you.
      </AppText>
      <SegmentedControl<DutyTab>
        options={[
          { value: 'today', label: 'Today' },
          { value: 'history', label: 'History' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {duties.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : duties.isError ? (
        <View style={{ gap: 12 }}>
          <ErrorBanner
            message={
              isNotFound(duties.error)
                ? 'Duties are not set up yet. Please tell the school office.'
                : friendlyError(duties.error)
            }
          />
          <Button label="Try again" tone="outline" onPress={() => void duties.refetch()} />
        </View>
      ) : tab === 'today' ? (
        <>
          {split.today.length > 0 ? (
            <AppText variant="caption">
              {doneToday} of {split.today.length} done today
            </AppText>
          ) : null}
          {split.today.length === 0 ? (
            <EmptyCard title="No duties for today" message="New work assigned to you will show here." />
          ) : (
            split.today.map((duty) => (
              <DutyCard key={duty.id} duty={duty} queuedActions={queuedByDuty.get(duty.id) ?? []} />
            ))
          )}
          {split.upcoming.length > 0 ? (
            <>
              <AppText variant="label" style={{ marginTop: 8 }}>
                Coming days
              </AppText>
              {split.upcoming.map((duty) => (
                <DutyCard
                  key={duty.id}
                  duty={duty}
                  queuedActions={queuedByDuty.get(duty.id) ?? []}
                  showDate
                />
              ))}
            </>
          ) : null}
        </>
      ) : split.history.length === 0 ? (
        <EmptyCard title="No past duties yet" message="Finished work will show here." />
      ) : (
        split.history.map((duty) => (
          <DutyCard key={duty.id} duty={duty} queuedActions={queuedByDuty.get(duty.id) ?? []} showDate />
        ))
      )}
      <Button
        label="Report a problem"
        tone="outline"
        icon="flag-outline"
        onPress={() => router.push('/staff/support-reports')}
      />
    </Screen>
  );
}

const REPORT_TYPES = [
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'water', label: 'Water' },
  { value: 'repair', label: 'Repair' },
  { value: 'other', label: 'Other' },
] as const;

/** Report a problem in school. Honest offline state: nothing is queued here. */
export function SupportProblemView() {
  const user = useAuthStore((state) => state.user);
  const offline = useConnectivityStore((state) => state.offline);
  const [type, setType] = useState<string>('cleaning');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);
  // One mutation id per report draft: retrying after a network failure
  // returns the saved report instead of filing it twice.
  const mutationIdRef = useRef<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => {
      if (offline) throw new ApiError(0, 'offline', { code: 'network_error' });
      if (!mutationIdRef.current) {
        mutationIdRef.current = `report-${user?.id ?? 'staff'}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      return roleDashboardsApi.supportReport({
        type,
        description: description.trim(),
        location: location.trim() || undefined,
        clientMutationId: mutationIdRef.current,
      });
    },
    onSuccess: () => {
      mutationIdRef.current = null;
      setSent(true);
      setDescription('');
      setLocation('');
    },
  });

  return (
    <Screen>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Report a Problem
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        {supportDesignationLabel(user)} · tell the school office.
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
              ? 'No internet. Report not sent. Your words stay here — send again when internet returns.'
              : isNotFound(mutation.error)
                ? 'Reports are not set up yet. Please tell the school office directly.'
                : friendlyError(mutation.error)
          }
        />
      ) : null}
      <SegmentedControl
        options={REPORT_TYPES.map((entry) => ({ value: entry.value, label: entry.label }))}
        value={type}
        onChange={(value) => {
          setType(value);
          setSent(false);
        }}
      />
      <TextField
        label="Place"
        value={location}
        onChangeText={setLocation}
        placeholder="Class 5 corridor, ground floor washroom"
      />
      <TextField
        label="What is the problem?"
        value={description}
        onChangeText={setDescription}
        placeholder="Write in short, clear words"
        multiline
      />
      <Button
        label="Send report"
        loading={mutation.isPending}
        disabled={description.trim().length < 3 || mutation.isPending}
        onPress={() => mutation.mutate()}
      />
    </Screen>
  );
}
