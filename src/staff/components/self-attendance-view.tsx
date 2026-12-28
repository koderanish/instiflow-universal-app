import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, View } from 'react-native';

import { ApiError } from '@staff/api/client';
import type { ScanLocation, ScanLocationStatus } from '@staff/api/services/staff.service';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row, SegmentedControl, TextField } from '@staff/components/ui';
import { useMyAttendance, useScanAttendanceQr } from '@staff/features/staff/hooks';
import {
  extractScanToken,
  isExpiredQrError,
  scanGeofenceErrorCopy,
  SCAN_LOCATION_NOTICE,
  scanResultCopy,
  type ScanQrResult,
} from '@staff/lib/attendance-qr';
import { formatClock, monthGrid, monthKey, monthLabel, shiftMonth } from '@staff/lib/dates';
import { friendlyError } from '@staff/lib/errors';
import { summarize } from '@staff/lib/summary';
import { PressableScale } from '@staff/motion/pressable-scale';
import { fonts, useTheme } from '@staff/theme';
import type { AttendanceStatus } from '@staff/types/staff';

type Tab = 'scan' | 'history';

/** '2026-12-29T08:05:00' or '08:05:00' -> '8:05 AM'. */
function formatScanTime(value: string | null): string {
  if (!value) return '';
  const timePart = value.includes('T') ? value.split('T')[1] ?? '' : value;
  return formatClock(timePart);
}

const LOCATION_TIMEOUT_MS = 5000;

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('location timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Device location at scan time. Hard geofence: without a granted location
 * the scan is not submitted at all (the backend blocks it too).
 */
async function fetchScanLocation(
  warm: { location: ScanLocation; atMs: number } | null,
): Promise<{ location: ScanLocation | null; locationStatus: ScanLocationStatus }> {
  if (Platform.OS === 'web') return { location: null, locationStatus: 'unavailable' };
  try {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status !== 'granted') return { location: null, locationStatus: 'denied' };
    try {
      const current = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        LOCATION_TIMEOUT_MS,
      );
      return {
        location: {
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
          accuracy: current.coords.accuracy ?? null,
        },
        locationStatus: 'granted',
      };
    } catch {
      if (warm && Date.now() - warm.atMs < 60_000) {
        return { location: warm.location, locationStatus: 'granted' };
      }
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) {
        return {
          location: {
            latitude: last.coords.latitude,
            longitude: last.coords.longitude,
            accuracy: last.coords.accuracy ?? null,
          },
          locationStatus: 'granted',
        };
      }
      return { location: null, locationStatus: 'unavailable' };
    }
  } catch {
    return { location: null, locationStatus: 'unavailable' };
  }
}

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

type ScanOutcome =
  | { kind: 'result'; result: ScanQrResult; locationStatus: ScanLocationStatus }
  | { kind: 'error'; message: string; expired: boolean };

function ScanPanel() {
  const { colors } = useTheme();
  const attendance = useMyAttendance();
  const [permission, requestPermission] = useCameraPermissions();
  const [manual, setManual] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ScanOutcome | null>(null);
  const busyRef = useRef(false);
  const warmLocation = useRef<{ location: ScanLocation; atMs: number } | null>(null);
  const scan = useScanAttendanceQr();

  // Warm up location early: the QR changes every 10 seconds, so a slow GPS
  // fix at scan time must not make the code expire.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let alive = true;
    void (async () => {
      try {
        const current = await Location.getForegroundPermissionsAsync();
        if (current.status !== 'granted') return;
        const position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (alive) {
          warmLocation.current = {
            location: {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy ?? null,
            },
            atMs: Date.now(),
          };
        }
      } catch {
        // Location is fetched again at scan time.
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const today = attendance.data?.today;
  const doneToday = Boolean(today?.check_in && today.check_out);

  const submit = async (raw: string) => {
    const token = extractScanToken(raw);
    if (!token || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setOutcome(null);
    try {
      const { location, locationStatus } = await fetchScanLocation(warmLocation.current);
      if (!location || locationStatus !== 'granted') {
        setOutcome({
          kind: 'error',
          expired: false,
          message:
            locationStatus === 'denied'
              ? 'Location permission is off. Allow location for InstiFlow in phone settings, then scan the new QR. Attendance not marked.'
              : 'Your location could not be read. Turn on phone location (GPS), then scan the new QR. Attendance not marked.',
        });
        return;
      }
      const result = await scan.mutateAsync({ token, location, locationStatus });
      setOutcome({ kind: 'result', result, locationStatus });
      setCode('');
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;
      const message = error instanceof ApiError ? error.message : null;
      const geofence =
        error instanceof ApiError
          ? scanGeofenceErrorCopy(error.backendCode, error.message, error.distanceMeters)
          : null;
      const expired = !geofence && isExpiredQrError(status, message);
      setOutcome({
        kind: 'error',
        expired,
        message:
          geofence ??
          (expired
            ? 'This QR expired. Scan the new QR on the Principal screen.'
            : friendlyError(error, 'Could not mark attendance. Please scan again.')),
      });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const scanAgain = () => {
    setOutcome(null);
    setCode('');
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

  if (outcome?.kind === 'result') {
    const copy = scanResultCopy(outcome.result, formatScanTime);
    return (
      <View style={{ gap: 14 }}>
        <Card>
          <Row>
            <IconTile name={copy.tone === 'good' ? 'checkmark' : 'time'} tone={copy.tone} />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">{copy.title}</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                {copy.detail}
              </AppText>
            </View>
          </Row>
        </Card>
        <Button label="Scan again" tone="outline" onPress={scanAgain} />
      </View>
    );
  }

  if (doneToday && !outcome) {
    return (
      <Card>
        <Row>
          <IconTile name="checkmark" tone="good" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">Done for today</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {`${formatScanTime(today?.check_in ?? null)} to ${formatScanTime(today?.check_out ?? null)}${today?.working_hours ? ` · ${today.working_hours} h` : ''}`}
            </AppText>
          </View>
        </Row>
      </Card>
    );
  }

  return (
    <View style={{ gap: 14 }}>
      <AppText muted style={{ fontSize: 15, lineHeight: 22 }}>
        {today?.check_in
          ? 'You are checked in. Scan the Principal QR again when you leave.'
          : 'Scan the QR on the Principal screen. It changes every 10 seconds.'}
      </AppText>
      <Card style={{ gap: 4 }}>
        <Row style={{ gap: 8 }}>
          <Ionicons name="location-outline" size={18} color={colors.accent} />
          <AppText variant="caption" style={{ flex: 1, lineHeight: 18 }}>
            {SCAN_LOCATION_NOTICE}
          </AppText>
        </Row>
      </Card>
      {outcome?.kind === 'error' ? <ErrorBanner message={outcome.message} /> : null}
      {busy ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 24 }}>
          <Loading />
          <AppText variant="caption">Marking attendance…</AppText>
        </Card>
      ) : manual ? (
        <View style={{ gap: 14 }}>
          <TextField
            label="Attendance code"
            value={code}
            onChangeText={setCode}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Paste the code"
          />
          <Button
            label="Mark attendance"
            loading={busy}
            disabled={code.trim().length === 0}
            onPress={() => void submit(code)}
          />
        </View>
      ) : permission?.granted ? (
        <View style={{ height: 300, borderRadius: 28, overflow: 'hidden', backgroundColor: '#1F1B18' }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={busy ? undefined : ({ data }) => void submit(data)}
          />
          <Corners />
        </View>
      ) : (
        <Card style={{ gap: 12 }}>
          <AppText variant="heading">Camera access needed</AppText>
          <AppText muted>The camera is only used to read the attendance QR.</AppText>
          <Button label="Allow camera" onPress={() => void requestPermission()} />
        </Card>
      )}
      {!busy ? (
        <Button
          label={manual ? 'Use camera instead' : 'Enter code instead'}
          tone="outline"
          onPress={() => setManual((m) => !m)}
        />
      ) : null}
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
 * Shared staff self-attendance: scan the Principal's dynamic QR
 * (check-in/out + location) and monthly history. Used by Staff/Drivers
 * (`/staff/attendance`), Teachers (`/teacher/self-attendance`) and Admin.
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
          <AppText variant="heading">Scan Attendance QR</AppText>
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
        {tab === 'scan' ? 'Scan Attendance QR' : 'Your attendance'}
      </AppText>
      {tab === 'scan' ? <ScanPanel /> : <HistoryPanel month={month} setMonth={setMonth} />}
    </Screen>
  );
}
