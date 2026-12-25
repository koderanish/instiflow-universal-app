import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, IconTile, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useActiveTrip, useMarkStopStatus, useMyRoute } from '@staff/features/staff/hooks';
import { PressableScale } from '@staff/motion/pressable-scale';
import { elapsedMinutes } from '@staff/tracking/rules';
import { startTrip, stopTrip } from '@staff/tracking/trip';
import { fonts, useTheme } from '@staff/theme';
import type { DriverRouteStop } from '@staff/types/staff';

function StopRow({
  stop,
  index,
  busy,
  onMark,
}: {
  stop: DriverRouteStop;
  index: number;
  busy: boolean;
  onMark: (stopId: number, status: 'arrived' | 'departed') => void;
}) {
  const { colors } = useTheme();
  const isDeparted = stop.status === 'departed';
  const isArrived = stop.status === 'arrived';

  const circleBg = isDeparted ? colors.goodBg : isArrived ? colors.accentTint : colors.border;
  const circleFg = isDeparted ? colors.goodFg : isArrived ? colors.accentInk : colors.muted;

  return (
    <Row
      style={{
        paddingVertical: 10,
        borderTopWidth: index === 0 ? 0 : 1,
        borderTopColor: colors.border,
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
      }}
    >
      <Row style={{ flex: 1, alignItems: 'center', gap: 10 }}>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: circleBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isDeparted ? (
            <Ionicons name="checkmark" size={16} color={circleFg} />
          ) : (
            <AppText style={{ fontSize: 12, fontFamily: fonts.bold, color: circleFg }}>{index + 1}</AppText>
          )}
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="heading" numberOfLines={1} style={{ fontSize: 15 }}>
            {stop.name}
          </AppText>
          <AppText variant="caption" numberOfLines={1} style={{ marginTop: 1 }}>
            {[
              stop.arrivalTime,
              stop.landmark,
              stop.lat != null && stop.lng != null ? 'Auto GPS' : 'Manual only',
            ]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
        </View>
      </Row>

      {isDeparted ? (
        <Chip label="Left" tone="good" />
      ) : isArrived ? (
        <PressableScale
          disabled={busy}
          onPress={() => onMark(stop.id, 'departed')}
          scaleTo={0.96}
          style={{
            backgroundColor: colors.goodBg,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            opacity: busy ? 0.5 : 1,
          }}
        >
          <AppText style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.goodFg }}>Mark Left</AppText>
        </PressableScale>
      ) : (
        <PressableScale
          disabled={busy}
          onPress={() => onMark(stop.id, 'arrived')}
          scaleTo={0.96}
          style={{
            backgroundColor: colors.accentTint,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 999,
            opacity: busy ? 0.5 : 1,
          }}
        >
          <AppText style={{ fontSize: 12, fontFamily: fonts.bold, color: colors.accentInk }}>Reached</AppText>
        </PressableScale>
      )}
    </Row>
  );
}

export default function TripScreen() {
  const { colors } = useTheme();
  const { trip, ready } = useActiveTrip(5_000);
  const route = useMyRoute(true, trip ? 10_000 : false);
  const markStop = useMarkStopStatus();
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);

  const end = async () => {
    setEnding(true);
    await stopTrip();
    setEnding(false);
    router.replace('/staff');
  };

  if (!ready) return <Screen><View /></Screen>;

  if (!trip) {
    return (
      <Screen gap={14}>
        <AppText variant="display">No trip running</AppText>
        <AppText muted>
          {route.data
            ? `Ready for ${route.data.name}. Start your trip whenever you leave.`
            : 'Start your trip from the Today tab when you are ready to leave.'}
        </AppText>
        {route.data ? (
          <Button
            label="Start trip"
            icon="play"
            height={64}
            loading={starting}
            onPress={async () => {
              setStarting(true);
              await startTrip(route.data!.routeId);
              setStarting(false);
            }}
          />
        ) : null}
        <Button label="Go to Today" onPress={() => router.replace('/staff')} />
      </Screen>
    );
  }

  const minutes = elapsedMinutes(trip.startedAt);
  const stops = route.data?.stops ?? [];
  const completedCount = stops.filter((s) => s.status === 'departed').length;

  return (
    <Screen gap={16}>
      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <AppText muted>{route.data?.name ?? 'Your route'}</AppText>
        <Chip label="Live" tone="good" dot />
      </Row>
      <View style={{ backgroundColor: colors.accentTint, borderRadius: 28, padding: 24 }}>
        <AppText variant="label" style={{ color: colors.accentInk }}>
          Trip running
        </AppText>
        <AppText style={{ fontFamily: 'DMSerifDisplay_400Regular', fontSize: 64, lineHeight: 70, marginTop: 10 }}>{`${minutes} min`}</AppText>
        <AppText style={{ fontFamily: 'HankenGrotesk_700Bold', fontSize: 28, lineHeight: 34, color: colors.accentInk, marginTop: 8 }}>
          {`${trip.distanceKm.toFixed(1)} km `}
          <AppText style={{ fontSize: 18, color: colors.accentInk }}>covered</AppText>
        </AppText>
      </View>

      <Card>
        <Row>
          <IconTile name="location" tone="good" />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">Parents can see your bus</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              Stops auto-update within 150m, or tap Reached / Left below.
            </AppText>
          </View>
        </Row>
      </Card>

      {/* Live Route Stoppages Timeline */}
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <AppText variant="label">Route stops</AppText>
          {stops.length > 0 ? (
            <Chip label={`${completedCount}/${stops.length} done`} tone={completedCount === stops.length ? 'good' : 'neutral'} />
          ) : null}
        </Row>
        {stops.length === 0 ? (
          <AppText variant="caption">
            No stops added for this route yet. Ask the school admin to add stops with GPS pins in Routes.
          </AppText>
        ) : (
          stops.map((stop, ix) => (
            <StopRow
              key={stop.id}
              stop={stop}
              index={ix}
              busy={markStop.isPending}
              onMark={(stopId, status) => markStop.mutate({ stopId, status })}
            />
          ))
        )}
      </Card>

      <View style={{ marginTop: 12, gap: 10 }}>
        <Button label="Hold to end trip" tone="danger" icon="stop" height={64} loading={ending} onLongPress={end} />
        <AppText variant="caption" style={{ textAlign: 'center' }}>
          Use only when the trip is over and the bus is parked
        </AppText>
      </View>
    </Screen>
  );
}
