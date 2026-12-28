import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { roleDashboardsApi } from '@staff/api/services';
import { QrCode } from '@staff/components/qr-code';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';

/**
 * My QR: the employee's own QR for gate attendance. The token comes from
 * GET /staff-attendance/my-qr and is shown only as a picture. When the
 * endpoint is not live yet, say so honestly instead of inventing a code.
 */
export function MyQrView() {
  const user = useAuthStore((state) => state.user);
  const query = useQuery({
    queryKey: ['my-qr', user?.id ?? 'anon'],
    queryFn: () => roleDashboardsApi.myQrToken(),
    retry: false,
  });

  return (
    <Screen refreshing={query.isRefetching} onRefresh={() => void query.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        My QR
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Show this at the gate for attendance.
      </AppText>

      {query.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : query.isError && !isNotFound(query.error) ? (
        <View style={{ gap: 12 }}>
          <ErrorBanner message={friendlyError(query.error)} />
          <Button label="Try again" tone="outline" onPress={() => void query.refetch()} />
        </View>
      ) : query.data ? (
        <Card style={{ alignItems: 'center', gap: 14, paddingVertical: 28 }}>
          <QrCode value={query.data} />
          <AppText variant="heading" numberOfLines={2} style={{ textAlign: 'center' }}>
            {user?.full_name ?? 'Staff'}
          </AppText>
          <AppText variant="caption" style={{ textAlign: 'center' }}>
            Do not share a photo of this code.
          </AppText>
        </Card>
      ) : (
        <Card>
          <Row>
            <IconTile name="qr-code" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">QR not ready yet</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                Your school has not set up staff QR codes. Scan the gate QR for attendance instead,
                or ask the school office.
              </AppText>
            </View>
          </Row>
        </Card>
      )}
    </Screen>
  );
}
