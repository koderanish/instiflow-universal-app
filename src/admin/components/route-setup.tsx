import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  deleteRecord,
  fetchObject,
  fetchRows,
  postRecord,
  putRecord,
} from '@admin/api';
import {
  addStop,
  attendantForRoute,
  attendantOptions,
  buildStopsBody,
  buildStudentsBody,
  busOptions,
  changeStudentStop,
  driverOptions,
  mergeAttendantOptions,
  mergeStudents,
  moveStop,
  numericId,
  parseRouteDetail,
  removeStudent,
  setupOptionsAttendants,
  studentChoice,
  type RouteStop,
  type RouteStudent,
} from '@admin/route-setup';
import { Button } from '@teacher/components/ui/button';
import { Input } from '@teacher/components/ui/input';
import { SearchInput } from '@teacher/components/ui/search-input';
import { Select } from '@teacher/components/ui/select';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

const NONE = '__none__';

/**
 * Route detail setup, opened by tapping a route in Admin > Routes:
 * pick bus / driver / bus attendant, add and order stops, and add,
 * move or remove students at a stop. Same cards, chips and dropdown
 * sheet as the rest of Admin; short English only.
 */
export function RouteSetup({
  routeId,
  readOnly,
  onChanged,
}: {
  routeId: string;
  readOnly: boolean;
  onChanged: () => void;
}) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [stops, setStops] = useState<RouteStop[] | null>(null);
  const [stopsDirty, setStopsDirty] = useState(false);
  const [newStopName, setNewStopName] = useState('');
  const [newStopTime, setNewStopTime] = useState('');
  const [showAddStudents, setShowAddStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const [selected, setSelected] = useState<Record<string, { id: string; name: string; classLabel: string }>>({});
  const [addStopName, setAddStopName] = useState('');
  const [changeFor, setChangeFor] = useState<string | null>(null);
  const stopsRouteRef = useRef<string | null>(null);

  const detail = useQuery({
    queryKey: ['admin', 'transport', 'route', routeId],
    queryFn: () => fetchObject(`/routes/${encodeURIComponent(routeId)}`),
    retry: 1,
  });
  const route = useMemo(
    () => (detail.data ? parseRouteDetail(detail.data) : null),
    [detail.data],
  );

  // Local stop list starts from the server once per route; after a save
  // we reset it from the refetched detail (stopsRouteRef cleared there).
  useEffect(() => {
    if (route && stopsRouteRef.current !== routeId) {
      stopsRouteRef.current = routeId;
      setStops(route.stops);
      setStopsDirty(false);
    }
  }, [route, routeId]);

  const buses = useQuery({
    queryKey: ['admin', 'transport', 'buses'],
    queryFn: () => fetchRows('/vehicles', { limit: 100 }),
  });
  const drivers = useQuery({
    queryKey: ['admin', 'transport', 'drivers'],
    queryFn: () => fetchRows('/drivers', { limit: 100 }),
  });
  // Attendants from BOTH sources, unioned: the backend-filtered
  // setup-options list and the full staff list. Either one alone
  // dropped real Bus Attendants live (ramu showed in Staff but not
  // here); a failure in one source must not blank the other.
  const staff = useQuery({
    queryKey: ['admin', 'transport', 'attendants'],
    queryFn: async () => {
      const [options, employees] = await Promise.allSettled([
        fetchObject('/routes/setup-options'),
        fetchRows('/employees', { limit: 500 }),
      ]);
      if (options.status === 'rejected' && employees.status === 'rejected') {
        throw employees.reason;
      }
      return mergeAttendantOptions(
        options.status === 'fulfilled' ? setupOptionsAttendants(options.value) : [],
        employees.status === 'fulfilled' ? attendantOptions(employees.value) : [],
      );
    },
  });
  const assignments = useQuery({
    queryKey: ['admin', 'transport', 'attendant-assignments'],
    queryFn: async () => {
      try {
        return await fetchRows('/transport/attendant/assignments');
      } catch {
        return [];
      }
    },
  });
  const currentAttendant = useMemo(
    () => attendantForRoute(assignments.data ?? [], routeId),
    [assignments.data, routeId],
  );

  const studentResults = useQuery({
    queryKey: ['admin', 'transport', 'student-search', studentSearch.trim()],
    queryFn: () =>
      studentSearch.trim()
        ? fetchRows('/students', { search: studentSearch.trim(), limit: 50 })
        : fetchRows('/routes/unassigned-students'),
    enabled: showAddStudents,
  });

  const refresh = async (message: string) => {
    setError(null);
    setSaved(message);
    stopsRouteRef.current = null;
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
  const run = (work: () => Promise<unknown>, message: string) =>
    mutation.mutate(async () => {
      await work();
      await refresh(message);
    });

  if (detail.isPending) return <Text variant="caption">Loading route setup…</Text>;
  if (detail.isError || !route) {
    return (
      <View style={styles.box}>
        <Text variant="caption" color="danger">Route setup could not load.</Text>
        <Button label="Try again" size="sm" variant="secondary" onPress={() => void detail.refetch()} />
      </View>
    );
  }

  const stopList = stops ?? route.stops;
  const attendantId = currentAttendant?.employeeId ?? route.attendantEmployeeId;
  const busy = mutation.isPending;

  const pickBus = (value: string) =>
    run(
      () => putRecord(`/routes/${encodeURIComponent(routeId)}/assign-vehicle`, {
        vehicleId: value === NONE ? null : value,
      }),
      value === NONE ? 'Bus removed from this route.' : 'Bus saved for this route.',
    );
  const pickDriver = (value: string) =>
    run(
      () => putRecord(`/routes/${encodeURIComponent(routeId)}/assign-driver`, {
        driverId: value === NONE ? null : value,
      }),
      value === NONE ? 'Driver removed from this route.' : 'Driver saved for this route.',
    );
  const pickAttendant = (value: string) => {
    if (value === NONE) {
      if (!currentAttendant) {
        setError('Attendant could not be removed here. Remove in Admin Panel > Transport.');
        return;
      }
      run(
        () => deleteRecord(`/transport/attendant/assignments/${encodeURIComponent(currentAttendant.assignmentId)}`),
        'Bus attendant removed from this route.',
      );
      return;
    }
    const employeeId = numericId(value);
    const routeNumeric = numericId(routeId);
    if (!employeeId || !routeNumeric) {
      setError('Attendant could not be saved. Please try again.');
      return;
    }
    run(
      () => postRecord('/transport/attendant/assignments', {
        employee_id: employeeId,
        route_id: routeNumeric,
        ...(numericId(route.vehicleId) ? { vehicle_id: numericId(route.vehicleId) } : {}),
      }),
      'Bus attendant saved. They will see this route\'s students in the app.',
    );
  };

  const saveStops = () =>
    run(
      () => putRecord(`/routes/${encodeURIComponent(routeId)}/stops`, buildStopsBody(stopList)),
      'Stops saved in this order.',
    );

  const saveStudents = (students: RouteStudent[], message: string) =>
    run(
      () => putRecord(`/routes/${encodeURIComponent(routeId)}/students`, buildStudentsBody(students)),
      message,
    );

  const addSelectedStudents = () => {
    try {
      const merged = mergeStudents(route.students, Object.values(selected), addStopName);
      setSelected({});
      setShowAddStudents(false);
      saveStudents(merged, 'Students added to this route.');
    } catch (err) {
      setError(adminErrorMessage(err));
    }
  };

  const choices = (studentResults.data ?? [])
    .map(studentChoice)
    .filter((choice): choice is NonNullable<typeof choice> => !!choice)
    .filter((choice) => !route.students.some((student) => student.id === choice.id));

  return (
    <View style={styles.box}>
      <Text variant="label">Route setup</Text>
      <Text variant="caption">
        {`${route.students.length} students · ${route.stops.length} stops`}
        {route.vehicleLabel ? ` · ${route.vehicleLabel}` : ' · No bus'}
        {route.driverLabel ? ` · ${route.driverLabel}` : ' · No driver'}
      </Text>
      {error ? <Text variant="caption" color="danger">{error}</Text> : null}
      {saved ? <Text variant="caption">{saved}</Text> : null}
      {readOnly ? <Text variant="caption">Preview only. Changes are off.</Text> : null}

      <Select
        label="Bus"
        value={route.vehicleId ?? NONE}
        placeholder="Select bus"
        disabled={readOnly || busy}
        options={[{ value: NONE, label: 'No bus' }, ...busOptions(buses.data ?? [])]}
        onSelect={pickBus}
      />
      {buses.isError ? <Text variant="caption" color="danger">Bus list could not load. Tap route again to retry.</Text> : null}
      <Select
        label="Driver"
        value={route.driverId ?? NONE}
        placeholder="Select driver"
        disabled={readOnly || busy}
        options={[{ value: NONE, label: 'No driver' }, ...driverOptions(drivers.data ?? [])]}
        onSelect={pickDriver}
      />
      {drivers.isError ? <Text variant="caption" color="danger">Driver list could not load. Tap route again to retry.</Text> : null}
      <Select
        label="Bus Attendant"
        value={attendantId ?? NONE}
        placeholder="Select bus attendant"
        disabled={readOnly || busy}
        options={[{ value: NONE, label: 'No bus attendant' }, ...(staff.data ?? [])]}
        onSelect={pickAttendant}
      />
      {staff.isError ? (
        <Text variant="caption" color="danger">Bus attendant list could not load. Tap route again to retry.</Text>
      ) : staff.isSuccess && staff.data.length === 0 ? (
        <Text variant="caption">No Bus Attendant staff yet. Add one in People &gt; Staff &gt; Add staff.</Text>
      ) : null}

      <Text variant="label">Stops</Text>
      {stopList.length === 0 ? (
        <Text variant="caption">No stops yet. Add the first stop below.</Text>
      ) : (
        stopList.map((stop, index) => (
          <View key={`${stop.id ?? stop.name}-${index}`} style={styles.row}>
            <Text variant="body" style={styles.rowText}>
              {`${index + 1}. ${stop.name}${stop.time ? ` · ${stop.time}` : ''}${stop.students ? ` · ${stop.students} students` : ''}`}
            </Text>
            {!readOnly ? (
              <>
                <Pressable accessibilityRole="button" accessibilityLabel={`Move ${stop.name} up`} disabled={index === 0 || busy} onPress={() => { setStops(moveStop(stopList, index, -1)); setStopsDirty(true); }} style={styles.smallButton}>
                  <Text variant="label">Up</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel={`Move ${stop.name} down`} disabled={index === stopList.length - 1 || busy} onPress={() => { setStops(moveStop(stopList, index, 1)); setStopsDirty(true); }} style={styles.smallButton}>
                  <Text variant="label">Down</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove stop ${stop.name}`}
                  disabled={busy}
                  onPress={() => {
                    if (stop.students > 0) {
                      setError(`"${stop.name}" has ${stop.students} students. Move them to another stop first.`);
                      return;
                    }
                    setStops(stopList.filter((_, i) => i !== index));
                    setStopsDirty(true);
                  }}
                  style={styles.smallButton}
                >
                  <Text variant="label">Remove</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        ))
      )}
      {!readOnly ? (
        <>
          <Input label="New stop name" value={newStopName} onChangeText={setNewStopName} placeholder="e.g. Gandhi Chowk" autoCapitalize="words" />
          <Input label="Stop time (optional)" value={newStopTime} onChangeText={setNewStopTime} placeholder="07:30" />
          <Button
            label="Add stop"
            size="sm"
            variant="secondary"
            disabled={busy}
            onPress={() => {
              try {
                setStops(addStop(stopList, newStopName, newStopTime));
                setStopsDirty(true);
                setNewStopName('');
                setNewStopTime('');
                setError(null);
              } catch (err) {
                setError(adminErrorMessage(err));
              }
            }}
          />
          {stopsDirty ? (
            <Button label="Save stops" fullWidth loading={busy} onPress={saveStops} />
          ) : null}
        </>
      ) : null}

      <Text variant="label">Students on this route</Text>
      {route.students.length === 0 ? (
        <Text variant="caption">No students yet.</Text>
      ) : (
        route.students.map((student) => (
          <View key={student.id} style={styles.studentBox}>
            <View style={styles.row}>
              <Text variant="body" style={styles.rowText}>
                {student.name}
                {student.classLabel ? ` · ${student.classLabel}` : ''}
                {student.stopName ? ` · ${student.stopName}` : ' · No stop'}
              </Text>
              {!readOnly ? (
                <>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Change stop for ${student.name}`} disabled={busy} onPress={() => setChangeFor(changeFor === student.id ? null : student.id)} style={styles.smallButton}>
                    <Text variant="label">Change stop</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${student.name} from route`}
                    disabled={busy}
                    onPress={() =>
                      Alert.alert('Remove student', `Remove ${student.name} from this route?`, [
                        { text: 'Cancel', style: 'cancel' },
                        {
                          text: 'Remove',
                          style: 'destructive',
                          onPress: () => saveStudents(removeStudent(route.students, student.id), `${student.name} removed from this route.`),
                        },
                      ])
                    }
                    style={styles.smallButton}
                  >
                    <Text variant="label">Remove</Text>
                  </Pressable>
                </>
              ) : null}
            </View>
            {changeFor === student.id && !readOnly ? (
              <View style={styles.chipRow}>
                {route.stops.map((stop) => (
                  <Pressable
                    key={stop.name}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${student.name} to ${stop.name}`}
                    accessibilityState={{ selected: student.stopName === stop.name }}
                    disabled={busy}
                    onPress={() => {
                      setChangeFor(null);
                      saveStudents(
                        changeStudentStop(route.students, student.id, stop.name),
                        `${student.name} now boards at ${stop.name}.`,
                      );
                    }}
                    style={[styles.chip, student.stopName === stop.name && { backgroundColor: colors.accent }]}
                  >
                    <Text variant="label" style={student.stopName === stop.name ? { color: colors.onAccent } : undefined}>
                      {stop.name}
                    </Text>
                  </Pressable>
                ))}
                {route.stops.length === 0 ? <Text variant="caption">Add a stop first.</Text> : null}
              </View>
            ) : null}
          </View>
        ))
      )}

      {!readOnly ? (
        <>
          <Button
            label={showAddStudents ? 'Close add students' : 'Add students'}
            size="sm"
            variant={showAddStudents ? 'secondary' : 'primary'}
            disabled={busy}
            onPress={() => setShowAddStudents((value) => !value)}
          />
          {showAddStudents ? (
            <View style={styles.box}>
              <SearchInput value={studentSearch} onChangeText={setStudentSearch} placeholder="Search students" />
              <Text variant="caption">
                {studentSearch.trim()
                  ? 'Tap students to select. Adding moves a student from their old route.'
                  : 'Students with no route yet. Search to find any student.'}
              </Text>
              <Select
                label="Stop for selected students"
                value={addStopName || null}
                placeholder="Select stop"
                disabled={busy}
                options={route.stops.map((stop) => ({ value: stop.name, label: stop.name }))}
                onSelect={setAddStopName}
              />
              {route.stops.length === 0 ? (
                <Text variant="caption" color="danger">Add and save a stop first, then add students.</Text>
              ) : null}
              {studentResults.isPending ? (
                <Text variant="caption">Loading students…</Text>
              ) : studentResults.isError ? (
                <Text variant="caption" color="danger">Student list could not load.</Text>
              ) : choices.length === 0 ? (
                <Text variant="caption">No students found.</Text>
              ) : (
                choices.slice(0, 50).map((choice) => {
                  const isSelected = !!selected[choice.id];
                  return (
                    <Pressable
                      key={choice.id}
                      accessibilityRole="checkbox"
                      accessibilityLabel={choice.name}
                      accessibilityState={{ checked: isSelected }}
                      onPress={() =>
                        setSelected((prev) => {
                          const next = { ...prev };
                          if (next[choice.id]) delete next[choice.id];
                          else next[choice.id] = choice;
                          return next;
                        })
                      }
                      style={[styles.chip, isSelected && { backgroundColor: colors.accent }]}
                    >
                      <Text variant="label" style={isSelected ? { color: colors.onAccent } : undefined}>
                        {`${isSelected ? '✓ ' : ''}${choice.name}${choice.classLabel ? ` · ${choice.classLabel}` : ''}`}
                      </Text>
                    </Pressable>
                  );
                })
              )}
              <Button
                label={`Add selected (${Object.keys(selected).length})`}
                fullWidth
                loading={busy}
                disabled={Object.keys(selected).length === 0 || !addStopName}
                onPress={addSelectedStudents}
              />
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    box: { gap: spacing.md, marginTop: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
    rowText: { flex: 1, flexShrink: 1, minWidth: 120 },
    studentBox: { gap: spacing.sm },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
    smallButton: {
      borderRadius: 999,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
    },
  });
