import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator, StackCardStyleInterpolator } from '@react-navigation/stack';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';

import { AppContextProvider, useApp } from './src/context/AppContext';
import { ThemeProvider, useTheme, FontResources, Typography } from './src/theme';
import { LoginScreen } from './src/screens/LoginScreen';
import { PermissionsOnboardingScreen } from './src/screens/PermissionsOnboardingScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { HomeZoneMapScreen } from './src/screens/HomeZoneMapScreen';
import { AnalyticsScreen } from './src/screens/AnalyticsScreen';
import { AboutScreen } from './src/screens/AboutScreen';
import { FloatingTabBar } from './src/components/FloatingTabBar';
import { createSlidingTabNavigator, SlidingTabBarProps } from './src/components/SlidingTabNavigator';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { SolarEmblem } from './src/components/icons/solar';
import { MAIN_TAB_OPTIONS } from './src/navigation/tabNavigation';
import OutageAlarm from './modules/outage-alarm';

const ONBOARDING_KEY = 'sg_permissions_onboarding_done';

// Import background task definitions so they register at module load
import './src/services/foregroundService';
// Headless geofence ENTER/EXIT + remote background-fetch poll task definitions
import './src/services/geofenceTasks';

const Tab = createSlidingTabNavigator();
const Stack = createStackNavigator();

const STACK_OPEN_EASING = Easing.bezier(0.2, 0.9, 0.3, 1);
const STACK_CLOSE_EASING = Easing.bezier(0.32, 0.72, 0.35, 1);

const smoothSlideInterpolator: StackCardStyleInterpolator = ({
  current,
  next,
  inverted,
  layouts: { screen },
}) => {
  const progress = Animated.add(
    current.progress.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 1],
      extrapolate: 'clamp',
    }),
    next
      ? next.progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, 1],
          extrapolate: 'clamp',
        })
      : 0,
  );

  return {
    cardStyle: {
      opacity: current.progress.interpolate({
        inputRange: [0, 0.35, 1],
        outputRange: [0.88, 0.96, 1],
        extrapolate: 'clamp',
      }),
      transform: [
        {
          translateX: Animated.multiply(
            progress.interpolate({
              inputRange: [0, 1, 2],
              outputRange: [screen.width, 0, screen.width * -0.16],
              extrapolate: 'clamp',
            }),
            inverted,
          ),
        },
        {
          scale: next
            ? next.progress.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0.945],
                extrapolate: 'clamp',
              })
            : 1,
        },
      ],
    },
    overlayStyle: {
      opacity: current.progress.interpolate({
        inputRange: [0, 1],
        outputRange: [0, 0.28],
        extrapolate: 'clamp',
      }),
    },
  };
};

function MainTabs() {
  return (
    <Tab.Navigator
      {...MAIN_TAB_OPTIONS}
      tabBar={(props: SlidingTabBarProps) => <FloatingTabBar {...props} />}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ tabBarLabel: 'Overview' }} />
      <Tab.Screen name="History" component={HistoryScreen} options={{ tabBarLabel: 'Outages' }} />
      <Tab.Screen name="Analytics" component={AnalyticsScreen} options={{ tabBarLabel: 'Energy' }} />
    </Tab.Navigator>
  );
}

function SplashView({ dark, bg, text, brand }: { dark: boolean; bg: string; text: string; brand: string }) {
  return (
    <View style={[styles.splashContainer, { backgroundColor: bg }]}>
      <View style={styles.splashMarkWrap}>
        <SolarEmblem size={76} color={brand} accentColor={dark ? '#FFD06B' : '#F59E0B'} />
      </View>
      <Text style={[styles.splashTitle, { color: text }]}>SolarGuard</Text>
      <ActivityIndicator color={brand} size="small" style={{ marginTop: 22 }} />
    </View>
  );
}

function AppNavigator() {
  const { isLoggedIn, isAuthLoading } = useApp();
  const theme = useTheme();
  const { colors } = theme;
  const [onboardingChecked, setOnboardingChecked] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const done = await AsyncStorage.getItem(ONBOARDING_KEY);
        if (done === 'true') {
          if (active) setNeedsOnboarding(false);
          return;
        }
        // Skip automatically if all essential permissions are already granted
        let allGranted = false;
        try {
          const { status } = await Notifications.getPermissionsAsync();
          const notifOk = status === 'granted';
          if (Platform.OS === 'android') {
            const batteryOk = OutageAlarm.isIgnoringBatteryOptimizations();
            const exactOk = OutageAlarm.canScheduleExactAlarms();
            allGranted = notifOk && batteryOk && exactOk;
          } else {
            allGranted = notifOk;
          }
        } catch {
          allGranted = false;
        }
        if (allGranted) {
          await AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
          if (active) setNeedsOnboarding(false);
        } else {
          if (active) setNeedsOnboarding(true);
        }
      } catch {
        if (active) setNeedsOnboarding(false);
      } finally {
        if (active) setOnboardingChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleOnboardingDone = () => {
    AsyncStorage.setItem(ONBOARDING_KEY, 'true').catch(() => {});
    setNeedsOnboarding(false);
  };

  if (isAuthLoading || !onboardingChecked) {
    return (
      <SplashView
        dark={theme.dark}
        bg={colors.background}
        text={colors.textPrimary}
        brand={colors.brand}
      />
    );
  }

  if (needsOnboarding) {
    return <PermissionsOnboardingScreen onDone={handleOnboardingDone} />;
  }

  if (!isLoggedIn) {
    return <LoginScreen />;
  }

  return (
    <NavigationContainer
      theme={{
        dark: theme.dark,
        colors: {
          primary: colors.brand,
          background: colors.background,
          card: colors.surface1,
          text: colors.textPrimary,
          border: colors.divider,
          notification: colors.danger,
        },
        fonts: {
          regular: { fontFamily: Typography.fontFamily.regular, fontWeight: 'normal' },
          medium: { fontFamily: Typography.fontFamily.medium, fontWeight: '500' },
          bold: { fontFamily: Typography.fontFamily.bold, fontWeight: '700' },
          heavy: { fontFamily: Typography.fontFamily.bold, fontWeight: '900' },
        },
      }}
    >
      <Stack.Navigator
        detachInactiveScreens={false}
        screenOptions={{
          headerShown: false,
          gestureEnabled: true,
          gestureVelocityImpact: 0.45,
          cardOverlayEnabled: true,
          cardStyle: { backgroundColor: colors.background },
          cardStyleInterpolator: smoothSlideInterpolator,
          transitionSpec: {
            open: {
              animation: 'timing',
              config: { duration: 380, easing: STACK_OPEN_EASING },
            },
            close: {
              animation: 'timing',
              config: { duration: 300, easing: STACK_CLOSE_EASING },
            },
          },
        }}
      >
        <Stack.Screen name="MainTabs" component={MainTabs} />
        <Stack.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            transitionSpec: {
              open: {
                animation: 'timing',
                config: { duration: 290, easing: STACK_OPEN_EASING },
              },
              close: {
                animation: 'timing',
                config: { duration: 240, easing: STACK_CLOSE_EASING },
              },
            },
          }}
        />
        <Stack.Screen
          name="HomeZoneMap"
          component={HomeZoneMapScreen}
          options={{ gestureResponseDistance: 24 }}
        />
        <Stack.Screen name="About" component={AboutScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  const scheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts(FontResources);

  if (!fontsLoaded && !fontError) {
    const isDark = scheme === 'dark';
    return (
      <SplashView
        dark={isDark}
        bg={isDark ? '#0E1420' : '#F4F7FA'}
        text={isDark ? '#F3F6FB' : '#0F172A'}
        brand={isDark ? '#F7B033' : '#D9820B'}
      />
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <AppContextProvider>
          <ThemeProvider>
            <AppErrorBoundary>
              <AppNavigator />
            </AppErrorBoundary>
          </ThemeProvider>
        </AppContextProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashMarkWrap: {
    marginBottom: 16,
  },
  splashTitle: {
    fontFamily: 'Grotesk-Bold',
    fontSize: 32,
    letterSpacing: -0.9,
  },
});
