import { View } from 'react-native';
import { Tabs } from 'expo-router';

import { AdminTabBar } from '@admin/components/tab-bar';
import { hasAnyPermission, hasPermission } from '@shared/auth/permissions';
import { useAuthStore } from '@shared/stores/auth-store';
import { useTheme } from '@teacher/theme';

/**
 * Admin tabs: Today / Students / Finance / More. Office roles only see tabs
 * their access allows. The default tab bar is hidden and our custom animated
 * AdminTabBar is rendered below the navigator so the gliding pill, icons and
 * labels follow the same theme and motion as the Teacher tab bar.
 */
export default function AdminTabsLayout() {
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const showStudents = hasPermission(user, 'students.view');
  const showFinance = hasAnyPermission(user, ['finance.view', 'finance.collect', 'finance.manage']);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Tabs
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
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen
          name="students"
          options={{
            title: 'Students',
            href: showStudents ? undefined : null,
          }}
        />
        <Tabs.Screen
          name="finance"
          options={{
            title: 'Finance',
            href: showFinance ? undefined : null,
          }}
        />
        <Tabs.Screen name="more" options={{ title: 'More' }} />
      </Tabs>
      <AdminTabBar />
    </View>
  );
}
