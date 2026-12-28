import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { staffApi } from '@staff/api/services';
import { extractRows, pickText } from '@staff/api/services/role-dashboards.service';
import { Screen } from '@staff/components/screen';
import { AppText, Button, Card, Chip, ErrorBanner, IconTile, Loading, Row } from '@staff/components/ui';
import { friendlyError, isNotFound } from '@staff/lib/errors';

/** School notices, read-only. The backend decides which notices staff see. */
export function NoticesView() {
  const notices = useQuery({
    queryKey: ['staff', 'notices'],
    queryFn: async () => extractRows(await staffApi.notices()),
    retry: false,
  });
  const rows = notices.data ?? [];

  return (
    <Screen refreshing={notices.isRefetching} onRefresh={() => void notices.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Notices
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Messages from the school office.
      </AppText>

      {notices.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : notices.isError ? (
        isNotFound(notices.error) ? (
          <Card>
            <Row>
              <IconTile name="megaphone" tone="warn" />
              <View style={{ flex: 1 }}>
                <AppText variant="heading">Notices not set up yet</AppText>
                <AppText variant="caption" style={{ marginTop: 2 }}>
                  School notices will show here when this is set up.
                </AppText>
              </View>
            </Row>
          </Card>
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(notices.error)} />
            <Button label="Try again" tone="outline" onPress={() => void notices.refetch()} />
          </View>
        )
      ) : rows.length === 0 ? (
        <Card>
          <Row>
            <IconTile name="megaphone" tone="warn" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">No notices yet</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                New school notices will show here.
              </AppText>
            </View>
          </Row>
        </Card>
      ) : (
        rows.map((row, index) => {
          const title = pickText(row, ['title', 'heading', 'subject']) ?? 'School notice';
          const body = pickText(row, ['body', 'message', 'content', 'description']);
          const when = pickText(row, ['created_at', 'date', 'published_at']);
          const category = pickText(row, ['category']);
          return (
            <Card key={pickText(row, ['id']) ?? `notice-${index}`} style={{ paddingVertical: 14 }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <AppText variant="heading" style={{ flex: 1, minWidth: 0 }}>
                  {title}
                </AppText>
                {category ? <Chip label={category} /> : null}
              </Row>
              {body ? (
                <AppText muted style={{ marginTop: 6, fontSize: 14 }}>
                  {body}
                </AppText>
              ) : null}
              {when ? (
                <AppText variant="caption" style={{ marginTop: 8 }}>
                  {when.slice(0, 10)}
                </AppText>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}
