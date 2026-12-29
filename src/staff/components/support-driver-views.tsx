import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Linking, View } from 'react-native';
import { useState } from 'react';

import { roleDashboardsApi } from '@staff/api/services';
import { pickText, type Row } from '@staff/api/services/role-dashboards.service';
import { Screen } from '@staff/components/screen';
import {
  AppText,
  Button,
  Card,
  Chip,
  ErrorBanner,
  IconTile,
  Loading,
  Row as UiRow,
  SegmentedControl,
  TextField,
} from '@staff/components/ui';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import { useAuthStore } from '@staff/stores/auth-store';
import { ApiError } from '@staff/api/client';
import { useConnectivityStore } from '@teacher/lib/connectivity';

function EmptyCard({
  title,
  message,
  icon = 'clipboard',
}: {
  title: string;
  message: string;
  icon?: 'clipboard' | 'construct' | 'call';
}) {
  return (
    <Card>
      <UiRow>
        <IconTile name={icon} tone="warn" />
        <View style={{ flex: 1 }}>
          <AppText variant="heading" numberOfLines={2}>
            {title}
          </AppText>
          <AppText variant="caption" style={{ marginTop: 2 }}>
            {message}
          </AppText>
        </View>
      </UiRow>
    </Card>
  );
}

const SEVERITIES = [
  { value: 'low', label: 'Small' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'Urgent' },
] as const;

export function VehicleIssuesView() {
  const queryClient = useQueryClient();
  const userId = useAuthStore((state) => String(state.user?.id ?? ''));
  const offline = useConnectivityStore((state) => state.offline);
  const issues = useQuery({
    queryKey: ['staff', userId, 'vehicle-issues'],
    queryFn: () => roleDashboardsApi.vehicleIssues(),
    retry: false,
  });
  const [severity, setSeverity] = useState<string>('medium');
  const [description, setDescription] = useState('');
  const [sent, setSent] = useState(false);
  const mutation = useMutation({
    mutationFn: () => {
      if (offline) throw new ApiError(0, 'offline', { code: 'network_error' });
      return roleDashboardsApi.reportVehicleIssue({ description: description.trim(), severity });
    },
    onSuccess: () => {
      setSent(true);
      setDescription('');
      void queryClient.invalidateQueries({ queryKey: ['staff', userId, 'vehicle-issues'] });
    },
  });

  return (
    <Screen refreshing={issues.isRefetching} onRefresh={() => void issues.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Vehicle Issues
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Report a bus problem. Do not use an unsafe bus.
      </AppText>
      {sent ? (
        <Card>
          <UiRow>
            <IconTile name="checkmark" tone="good" />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">Issue reported</AppText>
              <AppText variant="caption" style={{ marginTop: 2 }}>
                The transport incharge can see it now.
              </AppText>
            </View>
          </UiRow>
        </Card>
      ) : null}
      {mutation.isError ? (
        <ErrorBanner
          message={
            offline
              ? 'No internet. Issue not reported. Try again when internet returns, or call the transport incharge.'
              : isNotFound(mutation.error)
                ? 'Vehicle issue reports are not set up yet. Please call the transport incharge.'
                : friendlyError(mutation.error)
          }
        />
      ) : null}
      <SegmentedControl
        options={SEVERITIES.map((entry) => ({ value: entry.value, label: entry.label }))}
        value={severity}
        onChange={(value) => {
          setSeverity(value);
          setSent(false);
        }}
      />
      <TextField
        label="What is wrong?"
        value={description}
        onChangeText={setDescription}
        placeholder="Brake sound, tyre, light, door..."
        multiline
      />
      <Button
        label="Report issue"
        loading={mutation.isPending}
        disabled={description.trim().length < 3}
        onPress={() => mutation.mutate()}
      />

      <AppText variant="label" style={{ marginTop: 8 }}>
        Recent issues
      </AppText>
      {issues.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : issues.isError ? (
        isNotFound(issues.error) ? (
          <EmptyCard
            icon="construct"
            title="No issue list yet"
            message="Reported issues will show here when this is set up."
          />
        ) : (
          <ErrorBanner message={friendlyError(issues.error)} />
        )
      ) : (issues.data ?? []).length === 0 ? (
        <EmptyCard
          icon="construct"
          title="No issues reported"
          message="Your bus has no open issues."
        />
      ) : (
        (issues.data ?? []).map((row, index) => (
          <Card key={pickText(row, ['id']) ?? `issue-${index}`} style={{ paddingVertical: 14 }}>
            <UiRow>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="heading" numberOfLines={2}>
                  {pickText(row, ['description', 'title', 'issue']) ?? 'Vehicle issue'}
                </AppText>
                <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                  {[pickText(row, ['vehicle', 'bus_number']), pickText(row, ['created_at', 'date'])]
                    .filter(Boolean)
                    .join(' · ') || 'Reported issue'}
                </AppText>
              </View>
              {pickText(row, ['status']) ? <Chip label={pickText(row, ['status']) ?? ''} /> : null}
            </UiRow>
          </Card>
        ))
      )}
    </Screen>
  );
}

export function EmergencyContactsView() {
  const userId = useAuthStore((state) => String(state.user?.id ?? ''));
  const contacts = useQuery({
    queryKey: ['staff', userId, 'emergency-contacts'],
    queryFn: () => roleDashboardsApi.emergencyContacts(),
    retry: false,
  });

  return (
    <Screen refreshing={contacts.isRefetching} onRefresh={() => void contacts.refetch()}>
      <AppText variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
        Emergency Contacts
      </AppText>
      <AppText muted style={{ fontSize: 14 }}>
        Call the school first in any emergency.
      </AppText>
      {contacts.isLoading ? (
        <Card>
          <Loading />
        </Card>
      ) : contacts.isError ? (
        isNotFound(contacts.error) ? (
          <EmptyCard
            icon="call"
            title="Contacts not set up yet"
            message="Ask the school office to add emergency contacts."
          />
        ) : (
          <View style={{ gap: 12 }}>
            <ErrorBanner message={friendlyError(contacts.error)} />
            <Button label="Try again" tone="outline" onPress={() => void contacts.refetch()} />
          </View>
        )
      ) : (contacts.data ?? []).length === 0 ? (
        <EmptyCard
          icon="call"
          title="No contacts yet"
          message="Ask the school office to add emergency contacts."
        />
      ) : (
        (contacts.data ?? []).map((row, index) => {
          const phone = pickText(row, ['phone', 'mobile', 'contact_number', 'number']);
          return (
            <Card key={pickText(row, ['id']) ?? `contact-${index}`} style={{ paddingVertical: 14 }}>
              <UiRow>
                <IconTile name="call" />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="heading" numberOfLines={2}>
                    {pickText(row, ['name', 'full_name', 'title']) ?? 'School contact'}
                  </AppText>
                  <AppText variant="caption" numberOfLines={2} style={{ marginTop: 2 }}>
                    {[pickText(row, ['role', 'designation']), phone].filter(Boolean).join(' · ') ||
                      'Emergency contact'}
                  </AppText>
                </View>
              </UiRow>
              {phone ? (
                <View style={{ marginTop: 12 }}>
                  <Button
                    label="Call"
                    icon="call"
                    height={48}
                    onPress={() => void Linking.openURL(`tel:${phone.replace(/[^0-9+]/g, '')}`)}
                  />
                </View>
              ) : null}
            </Card>
          );
        })
      )}
    </Screen>
  );
}
