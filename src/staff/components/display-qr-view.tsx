import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { staffApi } from '@staff/api/services';
import { QrCode } from '@staff/components/qr-code';
import { SchoolLocationView } from '@staff/components/school-location-view';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import {
  canDisplayAttendanceQr,
  displayCountdownSeconds,
  displayRefreshDue,
  resolveDisplayQrGate,
  schoolLocationSummary,
  SCHOOL_LOCATION_WARNING,
  type DisplayQr,
  type SchoolLocation,
} from '@staff/lib/attendance-qr';
import { friendlyError, isSchoolLocationNotSet } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';
import { useTheme } from '@staff/theme';

type Phase = 'checking' | 'setup' | 'qr' | 'error';

/**
 * Display Attendance QR (Admin / Principal / permission holders only).
 *
 * Flow order: school location first. Until a saved school location is
 * confirmed, no QR is requested or shown — the setup form (map pin,
 * current location, radius, save) is shown inline instead. After a
 * successful save the QR appears and changes every 10 seconds.
 * Refresh pauses while the screen is not focused.
 */
export function DisplayAttendanceQrView({
  onBack,
  hideTitle,
  onSetupLocation,
}: { onBack?: () => void; hideTitle?: boolean; onSetupLocation?: () => void } = {}) {
  const user = useAuthStore((state) => state.user);
  const { colors } = useTheme();
  const allowed = canDisplayAttendanceQr(user);
  const [phase, setPhase] = useState<Phase>('checking');
  const [location, setLocation] = useState<SchoolLocation | null>(null);
  const [qr, setQr] = useState<DisplayQr | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focused, setFocused] = useState(true);
  const fetchingRef = useRef(false);
  const focusedRef = useRef(true);
  const phaseRef = useRef<Phase>('checking');
  phaseRef.current = phase;

  const showSetup = useCallback(() => {
    setQr(null);
    setError(null);
    setPhase('setup');
  }, []);

  /** Fetch a fresh QR. Call only after school location is confirmed set. */
  const loadQr = useCallback(async (): Promise<boolean> => {
    try {
      const next = await staffApi.displayQr();
      const gate = resolveDisplayQrGate({
        locationConfigured: true,
        qrSchoolLocationConfigured: next.schoolLocationConfigured,
      });
      if (gate === 'setup') {
        // Backend says location is not set after all: no QR, setup first.
        showSetup();
        return false;
      }
      setQr(next);
      setFetchedAtMs(Date.now());
      setNowMs(Date.now());
      setError(null);
      setPhase('qr');
      return true;
    } catch (loadError) {
      if (isSchoolLocationNotSet(loadError)) {
        showSetup();
        return false;
      }
      setError(friendlyError(loadError, 'QR did not load. Check internet and try again.'));
      // Keep a QR already on screen; with none, show the error state.
      if (phaseRef.current !== 'qr') setPhase('error');
      return false;
    }
  }, [showSetup]);

  /** Location first, QR only after it is confirmed set. */
  const load = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const saved = await staffApi.schoolLocation();
      setLocation(saved);
      if (resolveDisplayQrGate({ locationConfigured: saved.configured }) === 'setup') {
        showSetup();
        return;
      }
      await loadQr();
    } catch (loadError) {
      if (isSchoolLocationNotSet(loadError)) {
        showSetup();
        return;
      }
      // Location could not be confirmed: fail closed, no QR on guesswork.
      setQr(null);
      setError(
        friendlyError(loadError, 'School location did not load. Check internet and try again.'),
      );
      setPhase('error');
    } finally {
      fetchingRef.current = false;
      setLoading(false);
    }
  }, [loadQr, showSetup]);

  const refreshQr = useCallback(async () => {
    if (fetchingRef.current || phaseRef.current !== 'qr') return;
    fetchingRef.current = true;
    try {
      await loadQr();
    } finally {
      fetchingRef.current = false;
      setLoading(false);
    }
  }, [loadQr]);

  /** Inline setup saved: location is confirmed, so show the QR now. */
  const onLocationSaved = useCallback(
    (saved: SchoolLocation) => {
      setLocation(saved);
      if (!saved.configured) {
        showSetup();
        return;
      }
      setPhase('checking');
      setLoading(true);
      if (fetchingRef.current) return;
      fetchingRef.current = true;
      void loadQr().finally(() => {
        fetchingRef.current = false;
        setLoading(false);
      });
    },
    [loadQr, showSetup],
  );

  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      setFocused(true);
      if (allowed) void load();
      return () => {
        focusedRef.current = false;
        setFocused(false);
      };
    }, [allowed, load]),
  );

  // Tick the countdown and rotate the QR — only while a QR is shown.
  useEffect(() => {
    if (!focused || !allowed || phase !== 'qr') return;
    const timer = setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (
        qr &&
        displayRefreshDue({
          expiresAt: qr.expiresAt,
          fetchedAtMs,
          refreshAfterSeconds: qr.refreshAfterSeconds,
          nowMs: now,
        })
      ) {
        void refreshQr();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [focused, allowed, phase, qr, fetchedAtMs, refreshQr]);

  if (!allowed) {
    return (
      <Screen>
        {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
        {hideTitle ? null : (
          <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
            Display Attendance QR
          </AppText>
        )}
        <Card>
          <Row>
            <IconTile name="lock-closed" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">No access</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Only Admin or Principal can display the attendance QR.
              </AppText>
            </View>
          </Row>
        </Card>
      </Screen>
    );
  }

  const secondsLeft =
    phase === 'qr' && qr
      ? displayCountdownSeconds({
          expiresAt: qr.expiresAt,
          fetchedAtMs,
          refreshAfterSeconds: qr.refreshAfterSeconds,
          nowMs,
        })
      : 0;
  const schoolName = qr?.schoolName ?? user?.institution?.name ?? null;
  const summary = schoolLocationSummary(location);

  return (
    <Screen refreshing={loading && phase === 'qr'} onRefresh={() => void load()}>
      {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
      {hideTitle ? null : (
        <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
          Display Attendance QR
        </AppText>
      )}

      {phase === 'setup' ? (
        <View style={{ gap: 14 }}>
          <View
            accessibilityRole="alert"
            style={{ backgroundColor: colors.warnBg, borderRadius: 18, padding: 14, gap: 6 }}
          >
            <Row style={{ gap: 8, alignItems: 'flex-start' }}>
              <Ionicons name="location-outline" size={22} color={colors.warnFg} />
              <AppText
                variant="heading"
                style={{ flex: 1, color: colors.warnFg, fontSize: 15, lineHeight: 21 }}
              >
                {SCHOOL_LOCATION_WARNING}
              </AppText>
            </Row>
            <AppText style={{ color: colors.warnFg, fontSize: 14, lineHeight: 20 }}>
              Set the school pin and radius below. The attendance QR will show after you save.
            </AppText>
          </View>
          <SchoolLocationView hideTitle embedded onSaved={onLocationSaved} />
        </View>
      ) : phase === 'error' ? (
        <View style={{ gap: 12 }}>
          <ErrorBanner message={error ?? 'QR did not load. Check internet and try again.'} />
          <Button
            label="Try again"
            onPress={() => {
              setLoading(true);
              setPhase('checking');
              void load();
            }}
          />
        </View>
      ) : phase !== 'qr' || !qr ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Loading />
          <AppText variant="caption">Checking school location…</AppText>
        </Card>
      ) : (
        <View style={{ gap: 14 }}>
          <AppText muted style={{ fontSize: 14 }}>
            Staff scan this QR in the app. It changes every 10 seconds.
          </AppText>
          <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
            {schoolName ? (
              <AppText variant="heading" numberOfLines={2} style={{ textAlign: 'center' }}>
                {schoolName}
              </AppText>
            ) : null}
            <QrCode value={qr.qrPayload} size={280} />
            <AppText variant="caption" style={{ textAlign: 'center' }}>
              {secondsLeft > 0 ? `New QR in ${secondsLeft} sec` : 'Getting new QR…'}
            </AppText>
          </Card>
          {summary ? (
            <Card style={{ gap: 4 }}>
              <Row>
                <IconTile name="location" tone="good" />
                <View style={{ flex: 1 }}>
                  <AppText variant="heading">School location</AppText>
                  <AppText variant="caption" style={{ marginTop: 2, lineHeight: 18 }}>
                    {summary}
                  </AppText>
                </View>
              </Row>
            </Card>
          ) : null}
          {error ? <ErrorBanner message={error} /> : null}
          <Button label="Refresh QR now" tone="outline" onPress={() => void refreshQr()} />
          {onSetupLocation ? (
            <Button
              label="Change school location"
              icon="location-outline"
              tone="outline"
              onPress={onSetupLocation}
            />
          ) : null}
        </View>
      )}
    </Screen>
  );
}
