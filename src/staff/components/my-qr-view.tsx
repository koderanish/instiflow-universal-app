import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { roleDashboardsApi } from '@staff/api/services';
import { MY_QR_TIMEOUT_MS, myQrViewState, shouldRetryMyQr } from '@staff/components/my-qr-state';
import { QrCode } from '@staff/components/qr-code';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';

/**
 * My QR: the employee's own QR for gate attendance. The token comes from
 * GET /staff-attendance/my-qr and is shown only as a picture. When the
 * endpoint is not live yet, say so honestly instead of inventing a code.
 * Loading is capped: after MY_QR_TIMEOUT_MS the spinner is replaced by a
 * clear message with retry — never an endless spinner.
 */
export function MyQrView({ onBack, hideTitle }: { onBack?: () => void; hideTitle?: boolean } = {}) {
  const user = useAuthStore((state) => state.user);
  const query = useQuery({
    queryKey: ['my-qr', user?.id ?? 'anon'],
    queryFn: ({ signal }) => roleDashboardsApi.myQrToken(signal),
    // First load can flake (cold backend); retry once automatically.
    retry: (failureCount, error) => shouldRetryMyQr(failureCount, isNotFound(error)),
    retryDelay: 800,
    // A stale cached token must not hide a fresh check on reopen.
    staleTime: 0,
  });

  // Elapsed time for the current attempt, so a hanging/paused fetch can be
  // cut off in the UI even before the request itself gives up.
  const attemptStart = useRef(Date.now());
  const [elapsedMs, setElapsedMs] = useState(0);
  const fetching = query.fetchStatus === 'fetching';
  useEffect(() => {
    if (!fetching) return;
    attemptStart.current = Date.now();
    setElapsedMs(0);
    const timer = setInterval(() => setElapsedMs(Date.now() - attemptStart.current), 500);
    return () => clearInterval(timer);
  }, [fetching]);

  const state = myQrViewState({
    status: query.status,
    data: query.data,
    errorIsNotFound: isNotFound(query.error),
    elapsedMs: fetching ? elapsedMs : 0,
  });
  const name = user?.full_name ?? 'Staff';
  const retry = () => {
    attemptStart.current = Date.now();
    setElapsedMs(0);
    void query.refetch();
  };

  return (
    <Screen refreshing={query.isRefetching} onRefresh={retry}>
      {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
      {hideTitle ? null : (
        <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
          My QR
        </AppText>
      )}
      <AppText muted style={{ fontSize: 14 }}>
        Show this at the gate for attendance.
      </AppText>

      {state === 'loading' ? (
        <Card style={{ alignItems: 'center', gap: 10, paddingVertical: 28 }}>
          <Loading />
          <AppText variant="heading" numberOfLines={2} style={{ textAlign: 'center' }}>
            {name}
          </AppText>
          <AppText variant="caption" style={{ textAlign: 'center' }}>
            Loading your QR…
          </AppText>
        </Card>
      ) : state === 'timeout' ? (
        <View style={{ gap: 12 }}>
          <Card>
            <Row>
              <IconTile name="qr-code" tone="warn" />
              <View style={{ flex: 1 }}>
                <AppText variant="heading">QR is taking too long</AppText>
                <AppText variant="caption" style={{ marginTop: 2 }}>
                  {name}, your QR did not load in {Math.round(MY_QR_TIMEOUT_MS / 1000)} seconds.
                  Check your internet connection, then tap Try again. If it keeps failing, your
                  account may not be linked to a staff profile yet — ask the school office to add
                  you in Staff with the same email.
                </AppText>
              </View>
            </Row>
          </Card>
          <Button label="Try again" tone="outline" onPress={retry} />
          {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
        </View>
      ) : state === 'error' ? (
        <View style={{ gap: 12 }}>
          <ErrorBanner message={friendlyError(query.error)} />
          <AppText variant="caption">
            {name}, if this keeps happening, your account may not be linked to a staff profile
            yet — ask the school office to add you in Staff with the same email.
          </AppText>
          <Button label="Try again" tone="outline" onPress={retry} />
        </View>
      ) : state === 'ready' && query.data ? (
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
          <QrCode value={query.data} />
          <AppText variant="heading" numberOfLines={2} style={{ textAlign: 'center' }}>
            {name}
          </AppText>
          <AppText variant="caption" style={{ textAlign: 'center' }}>
            Do not share a photo of this code.
          </AppText>
        </Card>
      ) : (
        <View style={{ gap: 12 }}>
          <Card>
            <Row>
              <IconTile name="qr-code" tone="warn" />
              <View style={{ flex: 1 }}>
                <AppText variant="heading">QR not ready yet</AppText>
                <AppText variant="caption" style={{ marginTop: 2 }}>
                  {name}, this account is not linked to a staff profile, so there is no staff QR
                  yet. Add this person in Staff on the web panel with the same email, then tap
                  Try again. Scanning staff QR still works from the menu.
                </AppText>
              </View>
            </Row>
          </Card>
          <Button label="Try again" tone="outline" onPress={retry} />
          {onBack ? <Button label="Back" tone="outline" onPress={onBack} /> : null}
        </View>
      )}
    </Screen>
  );
}
