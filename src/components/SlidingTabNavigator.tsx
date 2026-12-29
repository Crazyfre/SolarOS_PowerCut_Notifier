// SlidingTabNavigator — Real 1:1 finger-tracking horizontal tab pager backed by
// React Navigation's TabRouter + Reanimated 4 + Gesture Handler.
// Keeps full TabRouter semantics (backBehavior, jumpTo, navigate, useIsFocused)
// while sliding entire screens smoothly in lockstep with FloatingTabBar's pill.

import React, { useCallback, useEffect, useMemo } from 'react';
import { I18nManager, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  createNavigatorFactory,
  DefaultNavigatorOptions,
  ParamListBase,
  TabActionHelpers,
  TabActions,
  TabNavigationState,
  TabRouter,
  TabRouterOptions,
  useNavigationBuilder,
} from '@react-navigation/native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  Extrapolation,
  interpolate,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { getTabSwipeEdgeInsets } from '../navigation/tabNavigation';
import { TabPagerContext } from '../navigation/TabPagerContext';
import { haptics } from '../utils/haptics';

const SNAP_SPRING = {
  damping: 26,
  stiffness: 280,
  mass: 0.85,
  overshootClamping: false,
};

const TAP_SPRING = {
  damping: 25,
  stiffness: 250,
  mass: 0.88,
  overshootClamping: false,
};

export type SlidingTabScreenOptions = {
  title?: string;
  tabBarLabel?: string;
  tabBarAccessibilityLabel?: string;
  tabBarButtonTestID?: string;
};

export type SlidingTabNavigationEventMap = {
  tabPress: { data: undefined; canPreventDefault: true };
  tabLongPress: { data: undefined };
};

export interface SlidingTabBarProps {
  state: TabNavigationState<ParamListBase>;
  descriptors: Record<string, { options: SlidingTabScreenOptions }>;
  navigation: {
    emit: (event: {
      type: 'tabPress' | 'tabLongPress';
      target: string;
      canPreventDefault?: boolean;
    }) => { defaultPrevented: boolean };
    navigate: (name: string, params?: object) => void;
  };
  pagerProgress: SharedValue<number>;
}

type SlidingTabNavigatorProps = DefaultNavigatorOptions<
  ParamListBase,
  string | undefined,
  TabNavigationState<ParamListBase>,
  SlidingTabScreenOptions,
  SlidingTabNavigationEventMap,
  unknown
> &
  TabRouterOptions & {
    tabBar: (props: SlidingTabBarProps) => React.ReactNode;
  };

function PagerSlide({
  index,
  width,
  dir,
  progress,
  active,
  children,
}: {
  index: number;
  width: number;
  dir: 1 | -1;
  progress: SharedValue<number>;
  active: boolean;
  children: React.ReactNode;
}) {
  const animStyle = useAnimatedStyle(() => {
    const offset = index - progress.value;
    const distance = Math.abs(offset);
    return {
      transform: [{ translateX: offset * width * dir }],
      opacity: interpolate(distance, [0, 0.85, 1.15], [1, 0.9, 0.82], Extrapolation.CLAMP),
    };
  }, [index, width, dir]);

  return (
    <Animated.View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[styles.slide, { width }, animStyle]}
    >
      {children}
    </Animated.View>
  );
}

function SlidingTabNavigatorInner({
  initialRouteName,
  backBehavior,
  children,
  screenOptions,
  tabBar,
}: SlidingTabNavigatorProps) {
  const { state, navigation, descriptors, NavigationContent } = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    SlidingTabScreenOptions,
    SlidingTabNavigationEventMap
  >(TabRouter, {
    initialRouteName,
    backBehavior,
    children,
    screenOptions,
  });

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const edges = getTabSwipeEdgeInsets(insets);
  const reducedMotion = useReducedMotion();
  const dir: 1 | -1 = I18nManager.isRTL ? -1 : 1;
  const maxIndex = Math.max(0, state.routes.length - 1);

  const progress = useSharedValue(state.index);
  const startProgress = useSharedValue(state.index);
  const dragging = useSharedValue(false);
  const pendingIndex = useSharedValue(-1);
  const didEnd = useSharedValue(false);

  // Sync progress whenever route changes via tab press, Back, or deep link.
  // Skip restarting when a swipe gesture already launched its momentum spring.
  useEffect(() => {
    if (pendingIndex.value === state.index) {
      pendingIndex.value = -1;
      return;
    }
    pendingIndex.value = -1;
    if (reducedMotion) {
      progress.value = state.index;
    } else {
      progress.value = withSpring(state.index, TAP_SPRING);
    }
  }, [state.index, reducedMotion, progress, pendingIndex]);

  const commitTab = useCallback(
    (targetIndex: number) => {
      const route = state.routes[targetIndex];
      if (!route) return;
      haptics.selection();
      navigation.dispatch({
        ...TabActions.jumpTo(route.name, route.params),
        target: state.key,
      });
    },
    [navigation, state.key, state.routes],
  );

  const safeWidth = Math.max(1, width);
  const currentIndex = state.index;

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(maxIndex > 0)
        .activeOffsetX([-16, 16])
        .failOffsetY([-12, 12])
        .maxPointers(1)
        .hitSlop({ left: -edges.left, right: -edges.right })
        .onStart(() => {
          cancelAnimation(progress);
          dragging.value = true;
          didEnd.value = false;
          startProgress.value = progress.value;
        })
        .onUpdate((e) => {
          const raw = startProgress.value - (e.translationX * dir) / safeWidth;
          if (raw < 0) {
            progress.value = raw * 0.22;
          } else if (raw > maxIndex) {
            progress.value = maxIndex + (raw - maxIndex) * 0.22;
          } else {
            progress.value = raw;
          }
        })
        .onEnd((e) => {
          didEnd.value = true;
          dragging.value = false;
          const vp = -(e.velocityX * dir) / safeWidth;
          const base = Math.max(0, Math.min(maxIndex, Math.round(startProgress.value)));
          const delta = progress.value - base;

          let target = base;
          if (Math.abs(vp) > 0.6) {
            target = base + (vp > 0 ? 1 : -1);
          } else if (Math.abs(delta) > 0.22) {
            target = base + (delta > 0 ? 1 : -1);
          }
          target = Math.max(0, Math.min(maxIndex, target));

          pendingIndex.value = target !== currentIndex ? target : -1;
          if (reducedMotion) {
            progress.value = target;
          } else {
            progress.value = withSpring(target, { ...SNAP_SPRING, velocity: vp });
          }

          if (target !== currentIndex) {
            runOnJS(commitTab)(target);
          }
        })
        .onFinalize(() => {
          if (dragging.value && !didEnd.value) {
            dragging.value = false;
            pendingIndex.value = -1;
            if (reducedMotion) {
              progress.value = currentIndex;
            } else {
              progress.value = withSpring(currentIndex, SNAP_SPRING);
            }
          }
        }),
    [
      commitTab,
      currentIndex,
      didEnd,
      dir,
      dragging,
      edges.left,
      edges.right,
      maxIndex,
      pendingIndex,
      progress,
      reducedMotion,
      safeWidth,
      startProgress,
    ],
  );

  const tabBarNavigation = useMemo(
    () => ({
      emit: (event: {
        type: 'tabPress' | 'tabLongPress';
        target: string;
        canPreventDefault?: boolean;
      }) => {
        if (event.type === 'tabPress') {
          return navigation.emit({
            type: 'tabPress',
            target: event.target,
            canPreventDefault: true,
          });
        }
        navigation.emit({
          type: 'tabLongPress',
          target: event.target,
        });
        return { defaultPrevented: false };
      },
      navigate: (name: string, params?: object) => {
        navigation.dispatch({
          ...TabActions.jumpTo(name, params),
          target: state.key,
        });
      },
    }),
    [navigation, state.key],
  );

  return (
    <NavigationContent>
      <TabPagerContext.Provider value={true}>
        <View style={styles.root}>
          <GestureDetector gesture={pan}>
            <View style={styles.viewport} collapsable={false}>
              {state.routes.map((route, i) => (
                <PagerSlide
                  key={route.key}
                  index={i}
                  width={safeWidth}
                  dir={dir}
                  progress={progress}
                  active={i === state.index}
                >
                  {descriptors[route.key].render()}
                </PagerSlide>
              ))}
            </View>
          </GestureDetector>

          {tabBar({
            state,
            descriptors,
            navigation: tabBarNavigation,
            pagerProgress: progress,
          })}
        </View>
      </TabPagerContext.Provider>
    </NavigationContent>
  );
}

export const createSlidingTabNavigator = createNavigatorFactory(SlidingTabNavigatorInner);

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  viewport: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  slide: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
  },
});
