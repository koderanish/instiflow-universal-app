import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { staffApi } from '@staff/api/services';
import { QrCode } from '@staff/components/qr-code';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import {
  canDisplayAttendanceQr,
  displayCountdownSeconds,
  displayRefreshDue,
  type DisplayQr,
} from '@staff/lib/attendance-qr';
import { friendlyError } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';

/**
 * Display Attendance QR (Admin / Principal / permission holders only).
 * Shows a big QR that changes every 10 seconds; staff scan it in the app.
 * Refresh pauses while the screen is not focused.
 */
export function DisplayAttendanceQrView({
  onBack,
  hideTitle,
}: { onBack?: () => void; hideTitle?: boolean } = {}) {
  const user = useAuthStore((state) => state.user);
  const allowed = canDisplayAttendanceQr(user);
  const [qr, setQr] = useState<DisplayQr | null>(null);
  const [fetchedAtMs, setFetchedAtMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [focused, setFocused] = useState(true);
  const fetchingRef = useRef(false);
  const focusedRef = useRef(true);

  const load = useCallback(async () => {
    if (fetchingRef.current) return;
    fetchingRef.current = true;
    try {
      const next = await staffApi.displayQr();
      setQr(next);
      setFetchedAtMs(Date.now());
      setNowMs(Date.now());
      setError(null);
    } catch (loadError) {
      setError(friendlyError(loadError, 'QR did not load. Check internet and try again.'));
    } finally {
      fetchingRef.current = false;
      setLoading(false);
    }
  }, []);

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

  // Tick the countdown and refresh when due — only while focused.
  useEffect(() => {
    if (!focused || !allowed) return;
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
        void load();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [focused, allowed, qr, fetchedAtMs, load]);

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

  const secondsLeft = qr
    ? displayCountdownSeconds({
        expiresAt: qr.expiresAt,
        fetchedAtMs,
        refreshAfterSeconds: qr.refreshAfterSeconds,
        nowMs,
      })
    : 0;
  const schoolName = qr?.schoolName ?? user?.institution?.name ?? null;

  return (
    <Screen refreshing={loading && Boolean(qr)} onRefresh={() => void load()}>
      {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
      {hideTitle ? null : (
        <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
          Display Attendance QR
        </AppText>
      )}
      <AppText muted style={{ fontSize: 14 }}>
        Staff scan this QR in the app. It changes every 10 seconds.
      </AppText>

      {error && !qr ? (
        <View style={{ gap: 12 }}>
          <ErrorBanner message={error} />
          <Button
            label="Try again"
            onPress={() => {
              setLoading(true);
              void load();
            }}
          />
        </View>
      ) : !qr ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Loading />
          <AppText variant="caption">Loading QR…</AppText>
        </Card>
      ) : (
        <View style={{ gap: 14 }}>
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
          {error ? <ErrorBanner message={error} /> : null}
          <Button label="Refresh QR now" tone="outline" onPress={() => void load()} />
        </View>
      )}
    </Screen>
  );
}
