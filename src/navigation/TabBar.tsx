import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDays, House, Images, UserRound, UsersRound } from 'lucide-react-native';

import { Text } from '../components/ui';
import type { IconType } from '../components/ui';
import { fonts, sizes, useTheme } from '../theme';

const ICONS: Record<string, IconType> = {
  Home: House,
  Events: CalendarDays,
  Photos: Images,
  Societies: UsersRound,
  Profile: UserRound,
};

/**
 * Flat bottom navigation, part of the page rather than floating above it.
 * Active tab: an IAC Orange bar on top of the tab, a navy icon and a bold label.
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}>
      {state.routes.map((route, i) => {
        const focused = state.index === i;
        const Icon = ICONS[route.name] ?? House;
        const label = descriptors[route.key].options.title ?? route.name;

        const onPress = () => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name as never);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={label}
            style={styles.item}>
            {/* Mounted only while focused, so the bar never animates from a stale colour. */}
            {focused ? <View style={[styles.indicator, { backgroundColor: colors.primary }]} /> : null}
            <Icon
              size={sizes.tabIcon}
              color={focused ? colors.text : colors.textTertiary}
              strokeWidth={focused ? 2.3 : 1.8}
            />
            <Text
              variant="caption"
              color={focused ? 'text' : 'textTertiary'}
              style={focused ? styles.activeLabel : undefined}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  item: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 2 },
  indicator: { position: 'absolute', top: -StyleSheet.hairlineWidth, width: 28, height: 3 },
  activeLabel: { fontFamily: fonts.bold },
});
