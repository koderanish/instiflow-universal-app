import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { AppText, Card, Chip, Row } from '@staff/components/ui';
import { PressableScale } from '@staff/motion/pressable-scale';
import { fonts, useTheme } from '@staff/theme';

export interface RoleMenuItem {
  label: string;
  subtitle: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  href: Href;
  badge?: string;
}

/** One-tap menu rows in the staff UI family, used by every role home. */
export function RoleMenu({ items }: { items: readonly RoleMenuItem[] }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <Card style={{ paddingVertical: 4 }}>
      {items.map((item, index) => (
        <PressableScale
          key={item.label}
          accessibilityRole="button"
          accessibilityLabel={item.label}
          onPress={() => router.push(item.href)}
          scaleTo={0.98}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 14,
            paddingVertical: 14,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: colors.border,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              backgroundColor: colors.accentTint,
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Ionicons name={item.icon} size={20} color={colors.accentInk} />
          </View>
          <View style={{ flex: 1, flexShrink: 1, minWidth: 0 }}>
            <AppText numberOfLines={2} style={{ fontFamily: fonts.semibold, fontSize: 16 }}>
              {item.label}
            </AppText>
            <AppText variant="caption" numberOfLines={2} style={{ marginTop: 1 }}>
              {item.subtitle}
            </AppText>
          </View>
          {item.badge ? <Chip label={item.badge} tone="warn" /> : null}
          <Ionicons name="chevron-forward" size={18} color={colors.faint} />
        </PressableScale>
      ))}
    </Card>
  );
}

export function RoleMenuTitle({ children }: { children: string }) {
  return (
    <Row style={{ marginTop: 8 }}>
      <AppText variant="label">{children}</AppText>
    </Row>
  );
}
