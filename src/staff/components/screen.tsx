import type { PropsWithChildren } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineBanner } from '@staff/components/ui';
import { useTheme } from '@staff/theme';
import { useConnectivityStore } from '@teacher/lib/connectivity';

type ScreenProps = PropsWithChildren<{
  gap?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}>;

/** Page frame: themed background, 24px gutters, optional pull-to-refresh, and live offline banner. */
export function Screen({ children, gap = 14, refreshing = false, onRefresh }: ScreenProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const offline = useConnectivityStore((state) => state.offline);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 24, paddingBottom: 24, gap }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} colors={[colors.accent]} />
          ) : undefined
        }
      >
        {offline ? <OfflineBanner /> : null}
        {children}
      </ScrollView>
    </View>
  );
}
