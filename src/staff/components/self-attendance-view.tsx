import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row, SegmentedControl, TextField } from '@staff/components/ui';
import { useMyAttendance, useScan } from '@staff/features/staff/hooks';
import { formatClock, monthGrid, monthKey, monthLabel, shiftMonth } from '@staff/lib/dates';
import { friendlyError } from '@staff/lib/errors';
import { summarize } from '@staff/lib/summary';
import { PressableScale } from '@staff/motion/pressable-scale';
import { fonts, useTheme } from '@staff/theme';
import type { AttendanceStatus } from '@staff/types/staff';

type Tab = 'scan' | 'history';

function Corners() {
  const { colors } = useTheme();
  const corner = { position: 'absolute' as const, width: 40, height: 40, borderColor: colors.accent };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 70, right: 70, top: 50, bottom: 50 }}>
      <View style={[corner, { left: 0, top: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 14 }]} />
      <View style={[corner, { right: 0, top: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 14 }]} />
      <View style={[corner, { left: 0, bottom: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 14 }]} />
      <View style={[corner, { right: 0, bottom: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 14 }]} />
    </View>
  );
}

function ScanPanel() {
  const attendance = useMyAttendance();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const handled = useRef(false);

  const today = attendance.data?.today;
  const mode: 'in' | 'out' = today?.check_in && !today.check_out ? 'out' : 'in';
  const scan = useScan(mode);

  const submit = (token: string) => {
    if (handled.current || scan.isPending) return;
    handled.current = true;
    scan.mutate(token, { onSettled: () => (handled.current = false) });
  };

  if (attendance.isLoading) return <Loading />;

  if (attendance.isError && !attendance.data) {
    return (
      <View style={{ gap: 14 }}>
        <ErrorBanner message={friendlyError(attendance.error)} />
        <Button label="Try again" tone="outline" onPress={() => void attendance.refetch()} />
      </View>
    );
  }

  if (today?.check_in && today.check_out) {
    return (
      <Card>
        <Row>
          <IconTile name="checkmark" tone="good" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">Done for today</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {`${formatClock(today.check_in)} to ${formatClock(today.check_out)}${today.working_hours ? ` · ${today.working_hours} h` : ''}`}
            </AppText>
          </View>
        </Row>
      </Card>
    );
  }

  if (scan.isSuccess) {
    const result = scan.data;
    const text =
      mode === 'in'
        ? result && 'alreadyCheckedIn' in result && result.alreadyCheckedIn
          ? 'You were already checked in'
          : 'You are checked in'
        : 'You are checked out';
    return (
      <Card>
        <Row>
          <IconTile name="checkmark" tone="good" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{text}</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              Your attendance is saved.
            </AppText>
          </View>
        </Row>
      </Card>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <AppText muted style={{ fontSize: 15, lineHeight: 22 }}>
        {mode === 'in'
          ? 'Point your camera at the QR code displayed at the school gate.'
          : 'You are checked in. Scan the gate QR again when you leave.'}
      </AppText>
      {scan.isError ? <ErrorBanner message={friendlyError(scan.error)} /> : null}
      {manual ? (
        <View style={{ gap: 14 }}>
          <TextField
            label="Gate code"
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Paste the code shown at the gate"
          />
          <Button
            label={mode === 'in' ? 'Check in' : 'Check out'}
            loading={scan.isPending}
            disabled={code.trim().length === 0}
            onPress={() => submit(code.trim())}
          />
        </View>
      ) : permission?.granted ? (
        <View style={{ height: 300, borderRadius: 28, overflow: 'hidden', backgroundColor: '#1F1B18' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={scan.isPending ? undefined : ({ data }) => submit(data)}
          />
          <Corners />
        </View>
      ) : (
        <Card style={{ gap: 12 }}>
          <AppText variant="heading">Camera access needed</AppText>
          <AppText muted>The camera is only used to read the gate QR code.</AppText>
          <Button label="Allow camera" onPress={() => void requestPermission()} />
        </Card>
      )}
      <Button
        label={manual ? 'Use camera instead' : 'Enter code instead'}
        tone="outline"
        onPress={() => setManual((m) => !m)}
      />
    </View>
  );
}

function HistoryPanel({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const { colors } = useTheme();
  const attendance = useMyAttendance(month);
  const today = new Date();
  const todayKey = `${monthKey(today)}-${String(today.getDate()).padStart(2, '0')}`;
  const byDate = new Map((attendance.data?.days ?? []).map((d) => [d.date, d.status]));
  const dot: Record<AttendanceStatus, string> = {
    present: colors.goodDot,
    late: colors.warnFg,
    absent: colors.badFg,
    on_leave: colors.faint,
  };
  const s = summarize(attendance.data?.days ?? []);
  const atCurrentMonth = month >= monthKey(today);
  const cells = monthGrid(month);
  const tiles = [
    { label: 'Present', n: s.present, bg: colors.goodBg, fg: colors.goodFg },
    { label: 'Late', n: s.late, bg: colors.warnBg, fg: colors.warnFg },
    { label: 'Absent', n: s.absent, bg: colors.badBg, fg: colors.badFg },
  ];
  return (
    <View style={{ gap: 14 }}>
      <Card style={{ paddingHorizontal: 12, paddingTop: 14, paddingBottom: 8 }}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 4, paddingBottom: 8 }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            onPress={() => setMonth(shiftMonth(month, -1))}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText style={{ fontSize: 18, color: colors.faint }}>‹</AppText>
          </PressableScale>
          <AppText variant="title" style={{ fontSize: 22, lineHeight: 28 }}>
            {monthLabel(month)}
          </AppText>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Next month"
            accessibilityState={{ disabled: atCurrentMonth }}
            disabled={atCurrentMonth}
            onPress={() => setMonth(shiftMonth(month, 1))}
            style={{
              opacity: atCurrentMonth ? 0.35 : 1,
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: colors.bg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText style={{ fontSize: 18, color: colors.faint }}>›</AppText>
          </PressableScale>
        </Row>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
            <View key={`${w}${i}`} style={{ width: '14.28%', height: 30, alignItems: 'center', justifyContent: 'center' }}>
              <AppText variant="caption" style={{ fontFamily: fonts.semibold, fontSize: 12 }}>
                {w}
              </AppText>
            </View>
          ))}
          {cells.map((c, i) => {
            const status = c ? byDate.get(c.key) : undefined;
            const isToday = c?.key === todayKey;
            return (
              <View key={i} style={{ width: '14.28%', height: 46, alignItems: 'center', justifyContent: 'center' }}>
                {c ? (
                  <View
                    style={{
                      width: 38,
                      height: 44,
                      borderRadius: 12,
                      borderWidth: 2,
                      borderColor: isToday ? colors.accent : 'transparent',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 2,
                    }}
                  >
                    <AppText style={{ fontFamily: fonts.semibold, fontSize: 14, lineHeight: 18 }}>{c.day}</AppText>
                    <View
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: status ? dot[status] : 'transparent',
                      }}
                    />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </Card>
      <Row style={{ gap: 10 }}>
        {tiles.map((t) => (
          <View
            key={t.label}
            style={{
              flex: 1,
              backgroundColor: t.bg,
              borderRadius: 20,
              paddingHorizontal: 14,
              paddingVertical: 12,
            }}
          >
            <AppText style={{ fontSize: 22, lineHeight: 28, color: t.fg, fontFamily: fonts.bold }}>{t.n}</AppText>
            <AppText variant="caption" style={{ color: t.fg, fontFamily: fonts.semibold }}>
              {t.label}
            </AppText>
          </View>
        ))}
      </Row>
      {attendance.isLoading ? <Loading /> : null}
      {attendance.isError ? (
        <View style={{ gap: 10 }}>
          <ErrorBanner message={friendlyError(attendance.error)} />
          <Button label="Try again" tone="outline" onPress={() => void attendance.refetch()} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * Shared Base Staff self-attendance experience (Gate QR check-in/out + monthly history).
 * Inherited by both Staff/Drivers (`/staff/attendance`) and Teachers (`/teacher/self-attendance`).
 */
export function SelfAttendanceView({ showBackButton = false }: { showBackButton?: boolean }) {
  const router = useRouter();
  const { colors } = useTheme();
  const [tab, setTab] = useState<Tab>('scan');
  const [month, setMonth] = useState(monthKey(new Date()));
  const activeQuery = useMyAttendance(tab === 'history' ? month : undefined);

  return (
    <Screen refreshing={activeQuery.isRefetching} onRefresh={() => void activeQuery.refetch()}>
      {showBackButton ? (
        <Row style={{ gap: 10, marginBottom: 4 }}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/teacher/(app)/(tabs)'))}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="chevron-back" size={20} color={colors.ink} />
          </PressableScale>
          <AppText variant="heading">Gate Check-in</AppText>
        </Row>
      ) : null}
      <SegmentedControl<Tab>
        options={[
          { value: 'scan', label: 'Check in' },
          { value: 'history', label: 'History' },
        ]}
        value={tab}
        onChange={setTab}
      />
      <AppText variant="display" style={{ marginTop: 8 }}>
        {tab === 'scan' ? 'Scan gate QR' : 'Your attendance'}
      </AppText>
      {tab === 'scan' ? <ScanPanel /> : <HistoryPanel month={month} setMonth={setMonth} />}
    </Screen>
  );
}
