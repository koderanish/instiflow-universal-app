import { View } from 'react-native';
import { Tabs } from 'expo-router';

import { ScreenThemeBoundary } from '@teacher/components/screen-theme-boundary';
import { TabBar } from '@teacher/components/tab-bar';
import { useTheme } from '@teacher/theme';

/**
 * Tab structure: Today / Diary / Messages / Me.
 * The default tab bar is hidden and our custom animated TabBar is rendered
 * below the navigator so the pill, icons and labels follow the theme.
 * `screenLayout` pins tabs that are not converted to the theme hooks yet to the light theme.
 */
export default function TabsLayout() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs
        screenLayout={({ route, children }) => <ScreenThemeBoundary routeName={route.name}>{children}</ScreenThemeBoundary>}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarStyle: { display: 'none' },
          animation: 'fade',
          transitionSpec: {
            animation: 'timing',
            config: { duration: 250, easing: (t: number) => 1 - Math.pow(1 - t, 3) },
          },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="diary" />
        <Tabs.Screen name="messages" />
        <Tabs.Screen name="profile" />
        {/* Still routable from other screens, but not in the bar */}
        <Tabs.Screen name="schedule" options={{ href: null }} />
        <Tabs.Screen name="assignments" options={{ href: null }} />
        <Tabs.Screen name="students" options={{ href: null }} />
      </Tabs>
      <TabBar />
    </View>
  );
}
