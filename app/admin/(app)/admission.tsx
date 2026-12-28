import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  adminErrorMessage,
  fetchObject,
  fetchRows,
  formatMoney,
  pickNumber,
  pickText,
  postRecord,
  type AdminRecord,
} from '@admin/api';
import { fetchAllSections, fetchClassSections, sectionIdOf, sectionsForClass } from '@admin/sections';
import { useAuthStore } from '@shared/stores/auth-store';
import { AppHeader } from '@teacher/components/ui/app-header';
import { Button } from '@teacher/components/ui/button';
import { Card } from '@teacher/components/ui/card';
import { Input } from '@teacher/components/ui/input';
import { Screen } from '@teacher/components/ui/screen';
import { Text } from '@teacher/components/ui/text';
import { spacing, useStyles, useTheme, type Theme } from '@teacher/theme';
import { ADMIN_PATHS } from '@admin/navigation';

/**
 * Admission easy flow: parent mobile → child → class & section → fees → admit.
 * Same parent mobile reuses one guardian, so siblings share one parent account.
 */
export default function AdminAdmissionScreen() {
  const router = useRouter();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => state.user?.id ?? 'anon');

  const [mobile, setMobile] = useState('');
  const [parentName, setParentName] = useState('');
  const [relation, setRelation] = useState('Mother');
  const [childName, setChildName] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [dob, setDob] = useState('');
  const [classId, setClassId] = useState<string | null>(null);
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [lookup, setLookup] = useState<AdminRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<AdminRecord | null>(null);

  const classes = useQuery({
    queryKey: ['admin', 'admission', 'classes', userId],
    queryFn: () => fetchRows('/classes', { limit: 100 }, undefined, 60_000),
    // One quick retry, then a clear error with a Try again button —
    // never an endless "Loading classes…" on a slow backend.
    retry: 1,
    staleTime: 60_000,
  });
  // Prefetch every section on mount, parallel with classes, so the
  // first class tap shows sections instantly from cache.
  const allSections = useQuery({
    queryKey: ['admin', 'admission', 'all-sections', userId],
    queryFn: () => fetchAllSections(),
    retry: 1,
    staleTime: 5 * 60_000,
  });
  const sections = useQuery({
    queryKey: ['admin', 'admission', 'sections', userId, classId],
    queryFn: () => fetchClassSections(classId ?? ''),
    enabled: !!classId && allSections.isSuccess && sectionsForClass(allSections.data ?? [], classId).length === 0,
    retry: 1,
    staleTime: 5 * 60_000,
  });
  const feePreview = useQuery({
    queryKey: ['admin', 'admission', 'fee-preview', classId, sectionId, mobile, dob],
    queryFn: () =>
      fetchObject(
        `/admissions/fee-preview?class_id=${encodeURIComponent(classId ?? '')}` +
          `&section_id=${encodeURIComponent(sectionId ?? '')}` +
          `&mobile=${encodeURIComponent(mobile.trim())}` +
          (dob.trim() ? `&dob=${encodeURIComponent(dob.trim())}` : ''),
      ),
    enabled: !!classId && !!sectionId && mobile.trim().length >= 10,
  });

  const sectionRows = useMemo(() => {
    const cached = classId ? sectionsForClass(allSections.data ?? [], classId) : [];
    if (cached.length > 0) return cached;
    const fromApi = sections.data ?? [];
    if (fromApi.length > 0) return fromApi;
    const selected = (classes.data ?? []).find((row) => pickText(row, ['id']) === classId);
    const embedded = selected?.sections;
    return Array.isArray(embedded)
      ? embedded.filter(
          (row): row is AdminRecord =>
            row !== null && typeof row === 'object' && !Array.isArray(row),
        )
      : [];
  }, [allSections.data, sections.data, classes.data, classId]);

  // One section only: select it, no extra tap needed.
  useEffect(() => {
    if (classId && !sectionId && sectionRows.length === 1) {
      const onlyId = sectionIdOf(sectionRows[0] ?? {});
      if (onlyId) setSectionId(onlyId);
    }
  }, [classId, sectionId, sectionRows]);

  const lookupParent = async () => {
    setLookupError(null);
    setLookup(null);
    if (mobile.trim().length < 10) {
      setLookupError('Enter the parent 10-digit mobile number.');
      return;
    }
    try {
      const result = await fetchObject(
        `/admissions/parent-lookup?mobile=${encodeURIComponent(mobile.trim())}`,
      );
      setLookup(result);
      const guardian =
        typeof result.guardian === 'object' && result.guardian !== null
          ? (result.guardian as AdminRecord)
          : result;
      const foundName = pickText(guardian, ['name', 'full_name']);
      if (foundName) setParentName(foundName);
      const foundRelation = pickText(guardian, ['relation']);
      if (foundRelation) setRelation(foundRelation);
    } catch (caught) {
      setLookupError(adminErrorMessage(caught));
    }
  };

  const admit = useMutation({
    mutationFn: async () => {
      if (mobile.trim().length < 10) throw new Error('Enter the parent 10-digit mobile number.');
      if (!parentName.trim()) throw new Error('Parent name is required.');
      if (!childName.trim()) throw new Error('Child name is required.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) {
        throw new Error('Enter date of birth as YYYY-MM-DD.');
      }
      if (!classId) throw new Error('Choose a class.');
      if (!sectionId) throw new Error('Choose a section.');
      return postRecord('/admissions', {
        guardian: { name: parentName.trim(), mobile: mobile.trim(), relation },
        student: {
          full_name: childName.trim(),
          gender,
          dob: dob.trim(),
        },
        class_id: Number(classId),
        section_id: Number(sectionId),
      });
    },
    onSuccess: async (result) => {
      setError(null);
      setDone(result);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'students'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    },
    onError: (caught) => setError(adminErrorMessage(caught)),
  });

  const feeTotal = feePreview.data
    ? pickNumber(feePreview.data, ['total_payable', 'total', 'total_amount', 'payable', 'amount'])
    : null;
  const siblingDiscount = (() => {
    if (!feePreview.data) return null;
    const raw = feePreview.data.sibling_discount;
    if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
      return pickNumber(raw as AdminRecord, ['amount']);
    }
    return pickNumber(feePreview.data, ['sibling_discount', 'discount', 'discount_amount']);
  })();
  const feeWarning = feePreview.data ? pickText(feePreview.data, ['warning']) : null;
  const existingChildren =
    lookup && Array.isArray(lookup.children) ? lookup.children.length : null;

  if (done) {
    const student =
      typeof done.student === 'object' && done.student !== null
        ? (done.student as AdminRecord)
        : done;
    return (
      <Screen>
        <AppHeader title="Admission done" onBack={() => router.back()} />
        <Card style={styles.card}>
          <Text variant="title">{pickText(student, ['full_name', 'name']) ?? childName}</Text>
          <Text variant="caption">
            Admission no: {pickText(student, ['admission_no']) ?? '—'}
          </Text>
          <Text variant="caption">Parent: {parentName} · {mobile}</Text>
          <Button label="View students" fullWidth onPress={() => router.replace(ADMIN_PATHS.students as Href)} />
          <Button
            label="Add sibling"
            variant="secondary"
            fullWidth
            onPress={() => {
              setDone(null);
              setChildName('');
              setDob('');
            }}
          />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppHeader
        title="New admission"
        subtitle="Parent mobile, child, class, fees, admit."
        onBack={() => router.back()}
      />

      <Card style={styles.card}>
        <Text variant="title">1. Parent</Text>
        <Input
          label="Parent mobile"
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
          placeholder="9811045678"
        />
        <Button label="Find parent" variant="secondary" onPress={() => void lookupParent()} />
        {lookupError ? (
          <Text variant="caption" color="danger">
            {lookupError}
          </Text>
        ) : null}
        {lookup ? (
          <Text variant="caption">
            {existingChildren !== null && existingChildren > 0
              ? `Existing parent found — ${existingChildren} child${existingChildren === 1 ? '' : 'ren'} already in school. This child joins the same parent.`
              : 'New parent will be created with this mobile.'}
          </Text>
        ) : null}
        <Input label="Parent name" value={parentName} onChangeText={setParentName} autoCapitalize="words" />
        <View style={styles.chips}>
          {['Mother', 'Father', 'Guardian'].map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`Relation ${option}`}
              onPress={() => setRelation(option)}
              style={[
                styles.chip,
                { backgroundColor: relation === option ? colors.accentTint : colors.card },
              ]}
            >
              <Text variant="label">{option}</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card style={styles.card}>
        <Text variant="title">2. Child</Text>
        <Input label="Child name" value={childName} onChangeText={setChildName} autoCapitalize="words" />
        <View style={styles.chips}>
          {(['male', 'female', 'other'] as const).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityLabel={`Gender ${option}`}
              onPress={() => setGender(option)}
              style={[
                styles.chip,
                { backgroundColor: gender === option ? colors.accentTint : colors.card },
              ]}
            >
              <Text variant="label">{option[0]?.toUpperCase()}{option.slice(1)}</Text>
            </Pressable>
          ))}
        </View>
        <Input
          label="Date of birth (YYYY-MM-DD) *"
          value={dob}
          onChangeText={setDob}
          placeholder="2016-09-02"
        />
      </Card>

      <Card style={styles.card}>
        <Text variant="title">3. Class & section</Text>
        {classes.isPending ? <Text variant="caption">Loading classes…</Text> : null}
        {classes.isError ? (
          <>
            <Text variant="caption" color="danger">
              Classes could not load. {adminErrorMessage(classes.error)}
            </Text>
            <Button
              label="Try again"
              variant="secondary"
              loading={classes.isRefetching}
              onPress={() => void classes.refetch()}
            />
          </>
        ) : null}
        {!classes.isPending && !classes.isError && (classes.data ?? []).length === 0 ? (
          <>
            <Text variant="caption">
              No classes yet. Add a class on the web panel first, then admit.
            </Text>
            <Button label="Try again" variant="secondary" onPress={() => void classes.refetch()} />
          </>
        ) : null}
        <View style={styles.chips}>
          {[...(classes.data ?? [])]
            .sort(
              (a, b) =>
                (pickNumber(b, ['sections_count']) ?? 0) - (pickNumber(a, ['sections_count']) ?? 0),
            )
            .map((row) => {
            const id = pickText(row, ['id']);
            if (!id) return null;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityLabel={pickText(row, ['name', 'class_name']) ?? 'Class'}
                onPress={() => {
                  setClassId(id);
                  setSectionId(null);
                }}
                style={[
                  styles.chip,
                  { backgroundColor: classId === id ? colors.accentTint : colors.card },
                ]}
              >
                <Text variant="label">
                  {pickText(row, ['name', 'class_name']) ?? `Class ${id}`}
                  {(classes.data ?? []).filter(
                    (other) =>
                      pickText(other, ['name', 'class_name']) ===
                      pickText(row, ['name', 'class_name']),
                  ).length > 1
                    ? ` · ${pickNumber(row, ['sections_count']) ?? 0} sections`
                    : ''}
                </Text>
              </Pressable>
            );
            })}
        </View>
        {classId ? (
          (allSections.isPending || sections.isPending) && sectionRows.length === 0 ? (
            <Text variant="caption">Loading sections…</Text>
          ) : sections.isError && sectionRows.length === 0 ? (
            <>
              <Text variant="caption" color="danger">
                Sections could not load. {adminErrorMessage(sections.error)}
              </Text>
              <Button
                label="Try again"
                variant="secondary"
                loading={sections.isRefetching}
                onPress={() => void sections.refetch()}
              />
            </>
          ) : sectionRows.length > 0 ? (
            <View style={styles.chips}>
              {sectionRows.map((row) => {
                const id = sectionIdOf(row);
                if (!id) return null;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`Section ${pickText(row, ['name', 'section_name']) ?? id}`}
                    onPress={() => setSectionId(id)}
                    style={[
                      styles.chip,
                      { backgroundColor: sectionId === id ? colors.accentTint : colors.card },
                    ]}
                  >
                    <Text variant="label">Section {pickText(row, ['name', 'section_name']) ?? id}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (pickNumber(
              (classes.data ?? []).find((row) => pickText(row, ['id']) === classId) ?? {},
              ['sections_count'],
            ) ?? 0) > 0 ? (
            <>
              <Text variant="caption" color="danger">
                Sections could not load. This class has sections on the web panel.
              </Text>
              <Button
                label="Try again"
                variant="secondary"
                loading={sections.isRefetching}
                onPress={() => void sections.refetch()}
              />
            </>
          ) : (
            <>
              <Text variant="caption">
                No sections found for this class. Add a section on the web panel, then retry.
              </Text>
              <Button
                label="Try again"
                variant="secondary"
                loading={sections.isRefetching}
                onPress={() => void sections.refetch()}
              />
            </>
          )
        ) : null}
      </Card>

      <Card style={styles.card}>
        <Text variant="title">4. Fees</Text>
        {!classId || !sectionId ? (
          <Text variant="caption">Choose class and section to see fees.</Text>
        ) : feePreview.isPending ? (
          <Text variant="caption">Loading fees…</Text>
        ) : feePreview.isError ? (
          <Text variant="caption" color="danger">
            {adminErrorMessage(feePreview.error)}
          </Text>
        ) : (
          <>
            <Text variant="label">Total payable: {formatMoney(feeTotal)}</Text>
            {siblingDiscount ? (
              <Text variant="caption">Sibling discount: {formatMoney(siblingDiscount)}</Text>
            ) : null}
            {feeWarning ? (
              <Text variant="caption" color="danger">
                {feeWarning}
              </Text>
            ) : null}
          </>
        )}
        {error ? (
          <Text variant="caption" color="danger">
            {error}
          </Text>
        ) : null}
        <Button
          label="Admit student"
          fullWidth
          loading={admit.isPending}
          onPress={() => admit.mutate()}
        />
      </Card>
    </Screen>
  );
}

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    card: { gap: spacing.md, marginTop: spacing.lg },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    chip: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 999,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
  });
