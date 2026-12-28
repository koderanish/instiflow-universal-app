import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  deleteRecord,
  fetchObject,
  putRecord,
} from '@admin/api';
import {
  assignmentLines,
  buildTransportBody,
  initialSelection,
  parseStudentTransport,
  routeBlockedReason,
  routeOptionLabel,
  selectPickup,
  selectRoute,
  stopOptionLabel,
  type TransportSelection,
} from '@admin/student-transport';
import { Button } from '@teacher/components/ui/button';
import { Select } from '@teacher/components/ui/select';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, type Theme } from '@teacher/theme';

/**
 * Transport section on the Admin student profile (Students > tap student):
 * current route/bus/driver/attendant/pickup/drop, then Route / Pickup stop
 * / Drop stop pickers with Save and Remove. Rendered only for
 * transport.manage (gated by the caller); preview is read-only.
 */
export function StudentTransport({
  studentId,
  studentName,
  readOnly,
  onChanged,
}: {
  studentId: string;
  studentName: string;
  readOnly: boolean;
  onChanged: () => void;
}) {
  const styles = useStyles(createStyles);
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState<TransportSelection>({
    routeId: null,
    pickupStopId: null,
    dropStopId: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const syncedRef = useRef<string | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'students', 'transport', studentId],
    queryFn: () => fetchObject(`/students/${encodeURIComponent(studentId)}/transport`),
    retry: 1,
  });
  const transport = useMemo(
    () => (query.data ? parseStudentTransport(query.data) : null),
    [query.data],
  );

  // Start from the saved assignment; a background refetch must not clobber
  // unsaved picks, so only re-sync when the assignment itself changed and
  // the admin has not edited since (save/remove clear the dirty flag).
  const assignmentKey = transport
    ? JSON.stringify(transport.assignment)
    : null;
  useEffect(() => {
    if (!transport || assignmentKey === null) return;
    if (syncedRef.current === assignmentKey) return;
    if (dirtyRef.current && syncedRef.current !== null) return;
    syncedRef.current = assignmentKey;
    setSelection(initialSelection(transport));
  }, [transport, assignmentKey]);

  const refresh = async (message: string) => {
    dirtyRef.current = false;
    syncedRef.current = null;
    setError(null);
    setSaved(message);
    await queryClient.invalidateQueries({
      queryKey: ['admin', 'students', 'transport', studentId],
    });
    // Route seat counts / student lists changed too.
    await queryClient.invalidateQueries({ queryKey: ['admin', 'transport'] });
    onChanged();
  };

  const mutation = useMutation({
    mutationFn: async (work: () => Promise<unknown>) => work(),
    onError: (err) => {
      setSaved(null);
      setError(adminErrorMessage(err));
    },
  });
  const busy = mutation.isPending;

  if (query.isPending) {
    return (
      <View style={styles.box}>
        <Text variant="label">Transport</Text>
        <Text variant="caption">Loading transport…</Text>
      </View>
    );
  }
  if (query.isError || !transport) {
    return (
      <View style={styles.box}>
        <Text variant="label">Transport</Text>
        <Text variant="caption" color="danger">
          Transport could not load.
        </Text>
        <Button
          label="Try again"
          size="sm"
          variant="secondary"
          onPress={() => void query.refetch()}
        />
      </View>
    );
  }

  const currentRouteId = transport.assignment?.routeId ?? null;
  const selectedRoute =
    transport.routes.find((route) => route.routeId === selection.routeId) ?? null;
  const stopOptions = (selectedRoute?.stops ?? []).map((stop) => ({
    value: stop.id,
    label: stopOptionLabel(stop),
  }));

  const pick = (next: TransportSelection) => {
    dirtyRef.current = true;
    setError(null);
    setSaved(null);
    setSelection(next);
  };

  const save = () => {
    let body: ReturnType<typeof buildTransportBody>;
    try {
      body = buildTransportBody(transport, selection);
    } catch (err) {
      setSaved(null);
      setError(adminErrorMessage(err));
      return;
    }
    const routeName = selectedRoute?.routeName ?? 'Route';
    const pickupName =
      selectedRoute?.stops.find((stop) => stop.id === selection.pickupStopId)?.name ?? '';
    const dropName =
      selectedRoute?.stops.find(
        (stop) => stop.id === (selection.dropStopId ?? selection.pickupStopId),
      )?.name ?? pickupName;
    mutation.mutate(async () => {
      await putRecord(`/students/${encodeURIComponent(studentId)}/transport`, body);
      await refresh(
        `Transport saved. ${routeName} · Pickup ${pickupName} · Drop ${dropName}.`,
      );
    });
  };

  const remove = () =>
    Alert.alert(
      'Remove transport',
      `Remove ${studentName} from ${transport.assignment?.routeName ?? 'this route'}? They will not be assigned to any route.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove transport',
          style: 'destructive',
          onPress: () =>
            mutation.mutate(async () => {
              await deleteRecord(`/students/${encodeURIComponent(studentId)}/transport`);
              setSelection({ routeId: null, pickupStopId: null, dropStopId: null });
              await refresh('Transport removed. Student is not assigned to any route.');
            }),
        },
      ],
    );

  return (
    <View style={styles.box}>
      <Text variant="label">Transport</Text>
      {assignmentLines(transport).map((line) => (
        <Text key={line} variant="caption">
          {line}
        </Text>
      ))}
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {saved ? <Text variant="caption">{saved}</Text> : null}
      {readOnly ? <Text variant="caption">Preview only. Changes are off.</Text> : null}

      <Select
        label="Route"
        value={selection.routeId}
        placeholder="Select route"
        disabled={readOnly || busy}
        options={transport.routes.map((route) => {
          const blocked = routeBlockedReason(route, currentRouteId);
          return {
            value: route.routeId,
            label: routeOptionLabel(route),
            disabled: blocked !== null,
            hint: blocked ?? undefined,
          };
        })}
        onSelect={(value) => {
          const route = transport.routes.find((entry) => entry.routeId === value);
          if (route) pick(selectRoute(selection, route));
        }}
      />
      {transport.routes.length === 0 ? (
        <Text variant="caption">
          No routes yet. Add a route in Transport &gt; Routes first.
        </Text>
      ) : null}
      <Select
        label="Pickup stop"
        value={selection.pickupStopId}
        placeholder={selectedRoute ? 'Select pickup stop' : 'Select route first'}
        disabled={readOnly || busy || !selectedRoute}
        options={stopOptions}
        onSelect={(value) => pick(selectPickup(selection, value))}
      />
      <Select
        label="Drop stop"
        value={selection.dropStopId}
        placeholder={selectedRoute ? 'Select drop stop' : 'Select route first'}
        disabled={readOnly || busy || !selectedRoute}
        options={stopOptions}
        onSelect={(value) => pick({ ...selection, dropStopId: value })}
      />
      {selectedRoute && selectedRoute.stops.length === 0 ? (
        <Text variant="caption" color="danger">
          {`${selectedRoute.routeName} has no stops yet. Add stops in Transport > Routes first.`}
        </Text>
      ) : null}

      {!readOnly ? (
        <>
          <Button
            label="Save transport"
            fullWidth
            loading={busy}
            disabled={!selection.routeId}
            onPress={save}
          />
          <View style={styles.row}>
            {transport.assigned ? (
              <Button
                label="Remove transport"
                size="sm"
                variant="danger"
                disabled={busy}
                onPress={remove}
              />
            ) : null}
            <Button
              label="Refresh"
              size="sm"
              variant="secondary"
              disabled={busy || query.isRefetching}
              onPress={() => {
                dirtyRef.current = false;
                syncedRef.current = null;
                setError(null);
                void query.refetch();
              }}
            />
          </View>
        </>
      ) : null}
    </View>
  );
}

const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    box: { gap: spacing.sm, marginTop: spacing.md },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  });
