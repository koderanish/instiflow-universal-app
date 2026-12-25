import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText, Chip } from '@parent/components/ui';
import { PulseDot } from '@parent/components/learn/learn-parts';
import { useT } from '@parent/i18n';
import { agoLabel, type BusLive, type BusMapState, type BusStopPoint } from '@parent/lib/bus-live';
import { fonts, radius, useStyles, useTheme, type Theme } from '@parent/theme';

function LivePill() {
  const t = useT();
  const styles = useStyles(createStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.livePill}>
      <PulseDot color={colors.goodDot} size={5} />
      <Text style={styles.livePillText}>{t('busMap.live')}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useStyles(createStyles);
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={styles.stat}>
      <AppText variant="caption" numberOfLines={1} style={{ fontSize: 13 }}>
        {label}
      </AppText>
      <AppText tabular numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.semibold, fontSize: 17, marginTop: 2 }}>
        {value}
      </AppText>
    </View>
  );
}

function summarizeStopProgress(stops: BusStopPoint[]): { label: string; detail: string; tone: 'good' | 'neutral' } | null {
  if (!stops.length) return null;
  const arrived = stops.find((s) => s.status === 'arrived');
  if (arrived) {
    const next = stops.find((s) => s.order > arrived.order && s.status === 'upcoming');
    return {
      label: `Reached ${arrived.name}`,
      detail: next ? `Next stop: ${next.name}` : 'Final stop on route',
      tone: 'good',
    };
  }
  const departed = stops.filter((s) => s.status === 'departed');
  const lastDeparted = departed[departed.length - 1];
  const nextUpcoming = stops.find((s) => s.status === 'upcoming');
  if (lastDeparted) {
    return {
      label: `Departed ${lastDeparted.name}`,
      detail: nextUpcoming ? `Next stop: ${nextUpcoming.name}` : 'All route stops completed',
      tone: 'good',
    };
  }
  if (nextUpcoming) {
    return {
      label: `Next stop: ${nextUpcoming.name}`,
      detail: nextUpcoming.arrivalTime ? `Scheduled ${nextUpcoming.arrivalTime}` : `${stops.length} stops on route`,
      tone: 'neutral',
    };
  }
  return null;
}

/**
 * Sheet-like card at the bottom of the live map: route, live state, speed, stop progress and how fresh the fix is.
 * It carries all the information, so it is also the whole screen when the map cannot be shown.
 */
export function BusInfoCard({ data, state, now }: { data: BusLive; state: BusMapState; now: Date }) {
  const t = useT();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { location } = data;
  const live = state.kind === 'live';
  const speed = live && location && typeof location.speedKmh === 'number' ? t('busMap.speedValue', { speed: Math.round(location.speedKmh) }) : null;
  const updated = location ? agoLabel(location.updatedAt, now, t) : null;
  const stopSummary = summarizeStopProgress(data.stops);

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.grabber} />
      <View style={styles.header}>
        <AppText accessibilityRole="header" variant="heading" numberOfLines={2} ellipsizeMode="tail" style={{ flex: 1 }}>
          {data.routeName ?? t('bus.title')}
        </AppText>
        {live ? <LivePill /> : <Chip label={t('busMap.notLive')} />}
      </View>
      {stopSummary ? (
        <View style={stopSummary.tone === 'good' ? styles.stopBannerGood : styles.stopBannerNeutral}>
          <AppText style={[styles.stopTitle, stopSummary.tone === 'good' ? styles.stopTitleGood : null]} numberOfLines={1}>
            {stopSummary.label}
          </AppText>
          <AppText variant="caption" numberOfLines={1}>
            {stopSummary.detail}
          </AppText>
        </View>
      ) : null}
      {live ? (
        <View style={styles.stats}>
          {speed ? <Stat label={t('busMap.speed')} value={speed} /> : null}
          {updated ? <Stat label={t('busMap.updated')} value={updated} /> : null}
        </View>
      ) : (
        <View accessible style={{ gap: 4 }}>
          <AppText style={{ fontFamily: fonts.semibold }}>{t('busMap.notLiveTitle')}</AppText>
          {updated ? (
            <AppText variant="caption" tabular>
              {t('busMap.lastSeen', { ago: updated })}
            </AppText>
          ) : (
            <AppText variant="caption">{t('busMap.notLiveBody')}</AppText>
          )}
        </View>
      )}
    </View>
  );
}

const createStyles = ({ colors, shadow }: Theme) =>
  StyleSheet.create({
    sheet: { backgroundColor: colors.card, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, paddingHorizontal: 20, paddingTop: 10, gap: 14, ...shadow.card },
    grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    stats: { flexDirection: 'row', gap: 12 },
    stat: { flex: 1, minWidth: 0 },
    livePill: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 30, paddingLeft: 6, paddingRight: 12, borderRadius: 15, backgroundColor: colors.goodBg },
    livePillText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.goodFg },
    stopBannerGood: { backgroundColor: colors.goodBg, borderRadius: radius.card, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
    stopBannerNeutral: { backgroundColor: colors.bg, borderRadius: radius.card, paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
    stopTitle: { fontFamily: fonts.semibold, fontSize: 14 },
    stopTitleGood: { color: colors.goodFg },
  });
