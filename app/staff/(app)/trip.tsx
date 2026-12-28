import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { AppText, Button, Card, Chip, ErrorBanner, IconTile, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useActiveTrip, useMarkStopStatus, useMyRoute } from '@staff/features/staff/hooks';
import { PressableScale } from '@staff/motion/pressable-scale';
import { friendlyError, isNotFound } from '@staff/lib/errors';
import {
  elapsedMinutes,
  formatStopDistance,
  haversineKm,
  sharingLabel,
  sharingState,
  type Point,
} from '@staff/tracking/rules';
import { startTrip, stopTrip } from '@staff/tracking/trip';
import { fonts, useTheme } from '@staff/theme';
import type { DriverRouteStop } from '@staff/types/staff';

function StopRow({
  stop,
  index,
  isLast,
  showBus,
  driverPos,
  isNext,
  busy,
  readOnly,
  onMark,
}: {
  stop: DriverRouteStop;
  index: number;
  isLast: boolean;
  showBus: boolean;
  driverPos: Point | null;
  isNext: boolean;
  busy: boolean;
  readOnly?: boolean;
  onMark: (stopId: number, status: 'arrived' | 'departed') => void;
}) {
  const { colors } = useTheme();
  const isDeparted = stop.status === 'departed';
  const isArrived = stop.status === 'arrived';

  const distanceKm =
    driverPos && stop.lat != null && stop.lng != null
      ? haversineKm(driverPos, { lat: stop.lat, lng: stop.lng })
      : null;

  const distanceLabel =
    distanceKm != null
      ? isArrived
        ? 'At stop'
        : formatStopDistance(distanceKm)
      : stop.lat != null && stop.lng != null
      ? readOnly
        ? 'Start trip for distance'
        : 'Locating...'
      : 'No GPS pin';

  const circleBg = showBus ? colors.accent : isDeparted ? colors.goodBg : isNext ? colors.accentTint : colors.border;
  const circleFg = showBus ? colors.onAccent : isDeparted ? colors.goodFg : isNext ? colors.accentInk : colors.muted;

  return (
    <Row
      style={{
        paddingVertical: 11,
        borderTopWidth: index === 0 ? 0 : 1,
        borderTopColor: colors.border,
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
      }}
    >
      <Row style={{ flex: 1, alignItems: 'center', gap: 10 }}>
        <View style={{ width: 32, alignItems: 'center', justifyContent: 'center' }}>
          {index > 0 ? (
            <View
              style={{
                position: 'absolute',
                top: -16,
                height: 18,
                width: 2,
                backgroundColor: isDeparted || showBus ? colors.accent : colors.border,
              }}
            />
          ) : null}
          {!isLast ? (
            <View
              style={{
                position: 'absolute',
                bottom: -16,
                height: 18,
                width: 2,
                backgroundColor: isDeparted ? colors.accent : colors.border,
              }}
            />
          ) : null}
          <View
            style={{
              width: showBus ? 32 : 28,
              height: showBus ? 32 : 28,
              borderRadius: showBus ? 16 : 14,
              backgroundColor: circleBg,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {showBus ? (
              <Ionicons name="bus" size={16} color={circleFg} />
            ) : isDeparted ? (
              <Ionicons name="checkmark" size={16} color={circleFg} />
            ) : (
              <AppText style={{ fontSize: 12, fontFamily: fonts.bold, color: circleFg }}>{index + 1}</AppText>
            )}
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <Row style={{ alignItems: 'center', gap: 6 }}>
            <AppText variant="heading" numberOfLines={1} style={{ fontSize: 15, flexShrink: 1 }}>
              {stop.name}
            </AppText>
            {isNext && !isArrived && !isDeparted ? (
              <View style={{ backgroundColor: colors.accentTint, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 }}>
                <AppText style={{ fontSize: 10, fontFamily: fonts.bold, color: colors.accentInk }}>NEXT</AppText>
              </View>
            ) : null}
          </Row>
          <AppText variant="caption" numberOfLines={1} style={{ marginTop: 2 }}>
            {[stop.arrivalTime, stop.landmark].filter(Boolean).join(' · ') || 'Scheduled stop'}
          </AppText>
          {!isDeparted ? (
            <Row style={{ alignItems: 'center', gap: 4, marginTop: 3 }}>
              <Ionicons
                name="navigate-outline"
                size={12}
                color={distanceKm != null && distanceKm <= 0.2 ? colors.goodFg : colors.accentInk}
              />
              <AppText
                style={{
                  fontSize: 12,
                  fontFamily: fonts.semibold,
                  color: distanceKm != null && distanceKm <= 0.2 ? colors.goodFg : colors.accentInk,
                }}
              >
                {distanceLabel}
              </AppText>
            </Row>
          ) : null}
        </View>
      </Row>

      {readOnly ? null : isDeparted ? (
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

const START_ERRORS = {
  unsupported: 'Trips can only be started from the phone app.',
  foreground_denied:
    'Location permission is needed to share the bus. Allow it in Settings and try again.',
  background_denied:
    'Choose "Allow all the time" for location, so the bus stays visible with the screen off.',
  already_started: 'A trip is already running.',
  offline: 'No internet. Trip not started. Check your connection and try again.',
  failed: 'Could not start the trip. Please try again.',
} as const;

export default function TripScreen() {
  const { colors } = useTheme();
  const { trip, ready } = useActiveTrip(5_000);
  const route = useMyRoute(true, trip ? 10_000 : false);
  const markStop = useMarkStopStatus();
  const [starting, setStarting] = useState(false);
  const [ending, setEnding] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [endError, setEndError] = useState<string | null>(null);
  const [fallbackPos, setFallbackPos] = useState<Point | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web' || trip?.last) return;
    let cancelled = false;
    (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== 'granted') return;
        const last = await Location.getLastKnownPositionAsync();
        if (!cancelled && last) {
          setFallbackPos({ lat: last.coords.latitude, lng: last.coords.longitude });
        }
        const cur = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!cancelled && cur) {
          setFallbackPos({ lat: cur.coords.latitude, lng: cur.coords.longitude });
        }
      } catch {
        // ignore if GPS is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trip?.last]);

  const end = async () => {
    if (ending) return;
    setEnding(true);
    setEndError(null);
    const result = await stopTrip();
    setEnding(false);
    if (!result.serverEnded) {
      setEndError('Could not end the trip. Check your internet and hold to end again.');
      return;
    }
    router.replace('/staff');
  };

  const start = async () => {
    if (starting || !route.data) return;
    setStarting(true);
    setStartError(null);
    const result = await startTrip(route.data.routeId);
    setStarting(false);
    if (!result.ok && result.reason !== 'already_started') {
      setStartError(START_ERRORS[result.reason]);
    }
  };

  if (!ready) return <Screen><View /></Screen>;

  const stops = route.data?.stops ?? [];

  if (!trip) {
    return (
      <Screen gap={14}>
        <AppText variant="display">{route.data?.trip ? 'Trip running' : 'No trip running'}</AppText>
        <AppText muted>
          {route.data
            ? route.data.trip
              ? `Trip is running on ${route.data.name}. Resume to share location from this phone.`
              : `Ready for ${route.data.name}. Start your trip whenever you leave.`
            : route.isLoading
              ? 'Loading your route…'
              : isNotFound(route.error)
                ? 'No route assigned yet. Ask the school admin to assign you a route.'
                : 'Could not load your route. Check your internet and try again.'}
        </AppText>
        {startError ? <ErrorBanner message={startError} /> : null}
        {route.data ? (
          <Button
            label={route.data.trip ? 'Resume trip' : 'Start trip'}
            icon="play"
            height={64}
            loading={starting}
            onPress={start}
          />
        ) : route.isError && !isNotFound(route.error) ? (
          <Button label="Try again" tone="outline" onPress={() => void route.refetch()} />
        ) : null}
        {route.data ? (
          <AppText variant="caption">
            {`${route.data.students} students on this route · ${
              route.data.trip ? 'Trip running on server' : 'Location sharing off'
            }`}
          </AppText>
        ) : null}
        {stops.length > 0 ? (
          <Card>
            <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <Row style={{ alignItems: 'center', gap: 6 }}>
                <Ionicons name="bus" size={15} color={colors.accentInk} />
                <AppText variant="label">Route stops</AppText>
              </Row>
              <Chip label={`${stops.length} stops`} />
            </Row>
            {stops.map((stop, ix) => (
              <StopRow
                key={stop.id}
                stop={stop}
                index={ix}
                isLast={ix === stops.length - 1}
                showBus={ix === 0}
                driverPos={fallbackPos}
                isNext={ix === 0}
                busy={false}
                readOnly
                onMark={() => undefined}
              />
            ))}
          </Card>
        ) : null}
        <Button label="Go to Today" onPress={() => router.replace('/staff')} />
      </Screen>
    );
  }

  const driverPos = trip.last ?? fallbackPos;
  const minutes = elapsedMinutes(trip.startedAt);
  const completedCount = stops.filter((s) => s.status === 'departed').length;
  const arrivedStop = stops.find((s) => s.status === 'arrived') ?? null;
  const nextStop = stops.find((s) => s.status === 'upcoming') ?? null;
  const busStopId = arrivedStop?.id ?? nextStop?.id ?? null;
  const nextStopDist =
    nextStop && driverPos && nextStop.lat != null && nextStop.lng != null
      ? formatStopDistance(haversineKm(driverPos, { lat: nextStop.lat, lng: nextStop.lng }))
      : null;
  const localSharing = sharingState(trip);
  const gpsStatus = route.data?.gpsStatus;
  const sharing =
    gpsStatus === 'live'
      ? 'live'
      : gpsStatus === 'stale'
        ? 'stale'
        : gpsStatus === 'no_location'
          ? 'waiting'
          : localSharing;

  return (
    <Screen gap={16}>
      <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
        <Row style={{ alignItems: 'center', gap: 6 }}>
          <Ionicons name="bus" size={16} color={colors.accentInk} />
          <AppText muted>{route.data?.name ?? 'Your route'}</AppText>
        </Row>
        <Chip
          label={sharing === 'live' ? 'Live' : sharing === 'waiting' ? 'Waiting for GPS' : 'Location delayed'}
          tone={sharing === 'live' ? 'good' : 'warn'}
          dot
        />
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
        {nextStop ? (
          <Row style={{ alignItems: 'center', gap: 6, marginTop: 12 }}>
            <Ionicons name="bus" size={14} color={colors.accentInk} />
            <AppText style={{ fontSize: 13, fontFamily: fonts.semibold, color: colors.accentInk }} numberOfLines={1}>
              {`Next: ${nextStop.name}${nextStopDist ? ` · ${nextStopDist}` : ''}`}
            </AppText>
          </Row>
        ) : null}
      </View>

      <Card>
        <Row>
          <IconTile name="location" tone={sharing === 'live' ? 'good' : 'warn'} />
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{sharingLabel(sharing)}</AppText>
            <AppText variant="caption" style={{ marginTop: 2 }}>
              {sharing === 'live'
                ? 'Stops auto-update within 150m, or tap Reached / Left below.'
                : 'Keep the app open. Sharing starts when GPS is found.'}
            </AppText>
          </View>
        </Row>
      </Card>
      {markStop.isError ? (
        <ErrorBanner
          message={friendlyError(markStop.error, 'Could not update the stop. Please try again.')}
        />
      ) : null}

      {/* Live Route Stoppages Timeline with Live Distances */}
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <Row style={{ alignItems: 'center', gap: 6 }}>
            <Ionicons name="bus" size={15} color={colors.accentInk} />
            <AppText variant="label">Route stops</AppText>
          </Row>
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
              isLast={ix === stops.length - 1}
              showBus={busStopId === stop.id}
              driverPos={driverPos}
              isNext={nextStop?.id === stop.id}
              busy={markStop.isPending}
              onMark={(stopId, status) => markStop.mutate({ stopId, status })}
            />
          ))
        )}
      </Card>

      {endError ? <ErrorBanner message={endError} /> : null}
      <View style={{ marginTop: 12, gap: 10 }}>
        <Button label="Hold to end trip" tone="danger" icon="stop" height={64} loading={ending} onLongPress={end} />
        <AppText variant="caption" style={{ textAlign: 'center' }}>
          Use only when the trip is over and the bus is parked
        </AppText>
      </View>
    </Screen>
  );
}
