import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';

import { hasAnyPermission, hasPermission } from '@shared/auth/permissions';
import { useAuthStore } from '@shared/stores/auth-store';
import { useTheme } from '@teacher/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IoniconName) {
  return function TabIcon({ color, size }: { color: unknown; size: number }) {
    return (
      <Ionicons name={name} size={size} color={typeof color === 'string' ? color : undefined} />
    );
  };
}

/** Admin tabs: Today / Students / Finance / More. Office roles only see tabs their access allows. */
export default function AdminTabsLayout() {
  const { colors } = useTheme();
  const user = useAuthStore((state) => state.user);
  const showStudents = hasPermission(user, 'students.view');
  const showFinance = hasAnyPermission(user, ['finance.view', 'finance.collect', 'finance.manage']);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: true,
        tabBarActiveTintColor: colors.accentInk,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen
        name="students"
        options={{
          title: 'Students',
          tabBarIcon: tabIcon('people-outline'),
          href: showStudents ? undefined : null,
        }}
      />
      <Tabs.Screen
        name="finance"
        options={{
          title: 'Finance',
          tabBarIcon: tabIcon('wallet-outline'),
          href: showFinance ? undefined : null,
        }}
      />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: tabIcon('grid-outline') }} />
    </Tabs>
  );
}
