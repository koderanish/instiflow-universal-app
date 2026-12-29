import { useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';

import { adminErrorMessage, fetchRows, postRecord } from '@admin/api';
import {
  buildAssignDutyBody,
  supportStaffOptions,
  type DutyPriority,
} from '@admin/support-duties';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Input } from '@teacher/components/ui/input';
import { Select } from '@teacher/components/ui/select';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';

function todayKey(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const PRIORITIES: readonly { value: DutyPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

/**
 * Assign one duty to one Support Staff member. The person is picked from
 * a dropdown of real support staff — never typed name matching. Shown
 * inside the Support Duties module; today's list sits below it.
 */
export function SupportDutyAssign({
  readOnly,
  onAssigned,
}: {
  readOnly?: boolean;
  onAssigned: () => void;
}) {
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const [title, setTitle] = useState('');
  const [staffId, setStaffId] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  const [date, setDate] = useState(todayKey());
  const [time, setTime] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<DutyPriority>('normal');
  const [photoRequired, setPhotoRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const staff = useQuery({
    queryKey: ['admin', 'support-duties', 'candidates'],
    queryFn: () => fetchRows('/duties/tasks/candidates'),
  });
  const options = supportStaffOptions(staff.data ?? []);

  const mutationIdRef = useRef<string | null>(null);
  const assign = useMutation({
    mutationFn: () => {
      if (!mutationIdRef.current) {
        mutationIdRef.current = `admin-app-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      }
      return postRecord(
        '/duties/tasks',
        buildAssignDutyBody(
          { title, staffId, location, date, time, instructions, priority, photoRequired },
          mutationIdRef.current,
        ),
      );
    },
    onSuccess: () => {
      mutationIdRef.current = null;
      const person = options.find((option) => option.value === staffId);
      setDone(`Duty given to ${person?.name ?? 'staff'}. It shows in their app.`);
      setTitle('');
      setLocation('');
      setTime('');
      setInstructions('');
      setPhotoRequired(false);
      setError(null);
      onAssigned();
    },
    onError: (err) => {
      setDone(null);
      setError(adminErrorMessage(err));
    },
  });

  if (readOnly) return null;

  return (
    <Card style={styles.card}>
      <Text variant="title">Assign duty</Text>
      <Input
        label="Duty name *"
        value={title}
        onChangeText={setTitle}
        placeholder="Clean Class 5 corridor"
        autoCapitalize="words"
      />
      <Select
        label="Staff member *"
        value={staffId}
        placeholder={staff.isLoading ? 'Loading staff...' : 'Select staff'}
        options={options.map((option) => ({ label: option.label, value: option.value }))}
        onSelect={setStaffId}
      />
      {staff.isError ? (
        <Text variant="caption" color="danger">
          Staff list could not load. Close and open this screen to try again.
        </Text>
      ) : !staff.isLoading && options.length === 0 ? (
        <Text variant="caption" color="danger">
          No Support Staff yet. Add one from Staff, then assign duties here.
        </Text>
      ) : null}
      <Input
        label="Place"
        value={location}
        onChangeText={setLocation}
        placeholder="Class 5 corridor, front garden"
        autoCapitalize="words"
      />
      <View style={styles.row}>
        <View style={styles.half}>
          <Input label="Date *" value={date} onChangeText={setDate} placeholder="2026-12-29" />
        </View>
        <View style={styles.half}>
          <Input label="Time" value={time} onChangeText={setTime} placeholder="07:30" />
        </View>
      </View>
      <Input
        label="Instructions"
        value={instructions}
        onChangeText={setInstructions}
        placeholder="Mop and empty both dustbins"
        autoCapitalize="sentences"
      />
      <Text variant="label">Priority</Text>
      <View style={styles.chipRow}>
        {PRIORITIES.map((entry) => (
          <Pressable
            key={entry.value}
            accessibilityRole="button"
            accessibilityLabel={entry.label}
            accessibilityState={{ selected: priority === entry.value }}
            onPress={() => setPriority(entry.value)}
            style={[styles.chip, priority === entry.value && { backgroundColor: colors.accent }]}
          >
            <Text
              variant="label"
              style={priority === entry.value ? { color: colors.onAccent } : undefined}
            >
              {entry.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel="Photo proof needed"
        accessibilityState={{ checked: photoRequired }}
        onPress={() => setPhotoRequired((value) => !value)}
        style={styles.chip}
      >
        <Text variant="label">
          {photoRequired ? '✓ Photo proof needed' : 'Photo proof needed'}
        </Text>
      </Pressable>
      <Text variant="caption">
        With photo proof on, they must take a photo before marking the duty done.
      </Text>
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      {done ? <Text variant="caption">{done}</Text> : null}
      <Button
        label="Give duty"
        fullWidth
        loading={assign.isPending}
        disabled={assign.isPending}
        onPress={() => {
          if (!assign.isPending) assign.mutate();
        }}
      />
    </Card>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: { marginTop: spacing.lg, gap: spacing.md },
    row: { flexDirection: 'row', gap: spacing.md },
    half: { flex: 1 },
    chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignSelf: 'flex-start',
    },
  });
