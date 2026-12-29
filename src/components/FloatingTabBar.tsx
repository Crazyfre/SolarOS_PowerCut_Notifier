// FloatingTabBar — Floating pill capsule bottom bar with spring-sliding active pill.
// Uses custom duotone tab icons (TabOverviewIcon, TabOutagesIcon, TabEnergyIcon)
// and expo-haptics selection feedback.

import React, { useEffect, useState } from 'react';
import { I18nManager, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useTheme, BorderRadius, Spacing, Typography } from '../theme';
import { TabEnergyIcon, TabOutagesIcon, TabOverviewIcon } from './icons/solar';
import { haptics } from '../utils/haptics';
import type { SlidingTabBarProps } from './SlidingTabNavigator';

const CAPSULE_PAD = 6;
const TAB_LABELS: Record<string, string> = {
  Dashboard: 'Overview',
  History: 'Outages',
  Analytics: 'Energy',
};

function renderTabIcon(routeName: string, color: string, active: boolean) {
  switch (routeName) {
    case 'History':
      return <TabOutagesIcon size={21} color={color} active={active} />;
    case 'Analytics':
      return <TabEnergyIcon size={21} color={color} active={active} />;
    case 'Dashboard':
    default:
      return <TabOverviewIcon size={21} color={color} active={active} />;
  }
}

type FloatingTabBarProps = Omit<SlidingTabBarProps, 'pagerProgress'> & {
  pagerProgress?: SharedValue<number>;
};

export function FloatingTabBar({ state, descriptors, navigation, pagerProgress }: FloatingTabBarProps) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [innerWidth, setInnerWidth] = useState(0);

  const count = state.routes.length;
  const maxIndex = Math.max(0, count - 1);
  const tabWidth = count > 0 && innerWidth > 0 ? innerWidth / count : 0;
  const fallbackIndex = useSharedValue(state.index);
  const dir = I18nManager.isRTL ? -1 : 1;

  useEffect(() => {
    if (pagerProgress) return;
    if (reducedMotion) {
      fallbackIndex.value = state.index;
    } else {
      fallbackIndex.value = withSpring(state.index, { damping: 22, stiffness: 260, mass: 0.9 });
    }
  }, [state.index, pagerProgress, reducedMotion, fallbackIndex]);

  const pillStyle = useAnimatedStyle(() => {
    const raw = pagerProgress ? pagerProgress.value : fallbackIndex.value;
    const clamped = Math.max(0, Math.min(maxIndex, raw));
    return {
      transform: [{ translateX: dir * clamped * tabWidth }],
    };
  }, [dir, maxIndex, tabWidth, pagerProgress]);

  const handleRowLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - innerWidth) > 0.5) {
      setInnerWidth(w);
      if (!pagerProgress) fallbackIndex.value = state.index;
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outer,
        {
          bottom: Math.max(insets.bottom, 10) + 10,
          paddingLeft: Math.max(insets.left, Spacing.lg),
          paddingRight: Math.max(insets.right, Spacing.lg),
        },
      ]}
    >
      <View
        style={[
          styles.capsule,
          {
            backgroundColor: colors.tabBarBg,
            borderColor: colors.tabBarBorder,
          },
          shadows.tabBar as object,
        ]}
      >
        <View style={styles.row} onLayout={handleRowLayout}>
          {tabWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePill,
                {
                  width: tabWidth,
                  backgroundColor: colors.tabBarActivePill,
                  borderColor: colors.brandBorder,
                },
                pillStyle,
              ]}
            />
          ) : null}

          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const { options } = descriptors[route.key];
            const label =
              TAB_LABELS[route.name] ??
              (typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name);
            const iconColor = focused ? colors.brand : colors.textSecondary;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                haptics.selection();
                navigation.navigate(route.name, route.params);
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={focused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                testID={options.tabBarButtonTestID}
                onPress={onPress}
                onLongPress={onLongPress}
                style={styles.tab}
              >
                {renderTabIcon(route.name, iconColor, focused)}
                <Text
                  style={[
                    styles.label,
                    focused && styles.labelActive,
                    { color: iconColor },
                  ]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.82}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  capsule: {
    width: '100%',
    maxWidth: 380,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    padding: CAPSULE_PAD,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 46,
    paddingVertical: 10,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
    zIndex: 1,
  },
  label: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 12.5,
    letterSpacing: -0.1,
  },
  labelActive: {
    fontFamily: Typography.fontFamily.semiBold,
  },
});
