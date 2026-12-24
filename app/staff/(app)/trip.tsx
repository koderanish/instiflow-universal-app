import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { AppText, Button, Card, Chip, IconTile, Row } from '@staff/components/ui';
import { Screen } from '@staff/components/screen';
import { useActiveTrip, useMyRoute } from '@staff/features/staff/hooks';
import { elapsedMinutes } from '@staff/tracking/rules';
import { stopTrip } from '@staff/tracking/trip';
import { useTheme } from '@staff/theme';

export default function TripScreen() {
  const { colors } = useTheme();
  const { trip, ready } = useActiveTrip(5_000);
  const route = useMyRoute(true);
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
      <Screen>
        <AppText variant="display">No trip running</AppText>
        <AppText muted>Start your trip from the Today tab when you are ready to leave.</AppText>
        <Button label="Go to Today" onPress={() => router.replace('/staff')} />
      </Screen>
    );
  }

  const minutes = elapsedMinutes(trip.startedAt);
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
              Works with the screen off. No need to touch the phone.
            </AppText>
          </View>
        </Row>
      </Card>
      <View style={{ marginTop: 24, gap: 10 }}>
        <Button label="Hold to end trip" tone="danger" icon="stop" height={64} loading={ending} onLongPress={end} />
        <AppText variant="caption" style={{ textAlign: 'center' }}>
          Use only when the trip is over and the bus is parked
        </AppText>
      </View>
    </Screen>
  );
}
