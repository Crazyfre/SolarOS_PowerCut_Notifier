// PermissionsOnboardingScreen — First-launch permission setup flow.
// Requests core alarm & notification permissions right when SolarGuard opens
// the first time, with plain explanations before each OS prompt so users never
// have to hunt through Settings. Re-checks live status whenever returning from
// Android system settings.

import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import OutageAlarm from '../../modules/outage-alarm';
import { useTheme, BorderRadius, PAGE_GUTTER, Spacing, Typography } from '../theme';
import { Badge, Button, Card, HorizonAura } from '../components/ui';
import { Battery, BellRing, Check, MapPin, ShieldCheck } from '../components/icons';
import { SolarEmblem } from '../components/icons/solar';
import { requestNotificationPermissions } from '../services/notifications';
import {
  getLocationPermissions,
  requestBackgroundLocationPermission,
  requestForegroundLocationPermission,
} from '../services/geofenceService';
import { haptics } from '../utils/haptics';

interface PermissionsOnboardingProps {
  onDone: () => void;
}

type PermStatus = boolean | null;

export function PermissionsOnboardingScreen({ onDone }: PermissionsOnboardingProps) {
  const { colors, shadows } = useTheme();
  const [notifOk, setNotifOk] = useState<PermStatus>(null);
  const [batteryOk, setBatteryOk] = useState<PermStatus>(null);
  const [exactAlarmOk, setExactAlarmOk] = useState<PermStatus>(null);
  const [locationBgOk, setLocationBgOk] = useState<PermStatus>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const checkAll = useCallback(async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setNotifOk(status === 'granted');
    } catch {
      setNotifOk(false);
    }

    if (Platform.OS === 'android') {
      try {
        setBatteryOk(OutageAlarm.isIgnoringBatteryOptimizations());
      } catch {
        setBatteryOk(false);
      }
      try {
        setExactAlarmOk(OutageAlarm.canScheduleExactAlarms());
      } catch {
        setExactAlarmOk(false);
      }
    } else {
      setBatteryOk(true);
      setExactAlarmOk(true);
    }

    try {
      const loc = await getLocationPermissions();
      setLocationBgOk(loc.background);
    } catch {
      setLocationBgOk(false);
    }
  }, []);

  useEffect(() => {
    checkAll();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkAll();
    });
    return () => sub.remove();
  }, [checkAll]);

  const grantNotifications = async () => {
    setBusy('notif');
    try {
      const ok = await requestNotificationPermissions();
      setNotifOk(ok);
      if (ok) haptics.success();
    } finally {
      setBusy(null);
    }
  };

  const openBatterySettings = () => {
    haptics.light();
    if (Platform.OS === 'android') {
      Linking.sendIntent('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS').catch(() => {
        Linking.openSettings().catch(() => {});
      });
    } else {
      Linking.openSettings().catch(() => {});
    }
  };

  const openExactAlarmSettings = () => {
    haptics.light();
    try {
      OutageAlarm.openExactAlarmSettings();
    } catch {
      Linking.openSettings().catch(() => {});
    }
  };

  const grantLocation = async () => {
    setBusy('loc');
    try {
      const fg = await requestForegroundLocationPermission();
      if (!fg) {
        setLocationBgOk(false);
        return;
      }
      const bg = await requestBackgroundLocationPermission();
      setLocationBgOk(bg);
      if (bg) haptics.success();
    } finally {
      setBusy(null);
    }
  };

  const essentialGranted = notifOk === true && batteryOk === true && exactAlarmOk === true;
  const essentialCount = [notifOk, batteryOk, exactAlarmOk].filter((v) => v === true).length;

  const handlePrimaryAction = async () => {
    if (essentialGranted) {
      haptics.success();
      onDone();
      return;
    }
    if (notifOk !== true) {
      await grantNotifications();
      return;
    }
    if (exactAlarmOk !== true) {
      openExactAlarmSettings();
      return;
    }
    if (batteryOk !== true) {
      openBatterySettings();
      return;
    }
    onDone();
  };

  const primaryLabel = essentialGranted
    ? 'Get started'
    : notifOk !== true
      ? 'Allow notifications'
      : exactAlarmOk !== true
        ? 'Enable exact alarms'
        : 'Disable battery restrictions';

  const items: {
    key: string;
    title: string;
    subtitle: string;
    optional?: boolean;
    granted: PermStatus;
    icon: React.ReactNode;
    iconBg: string;
    actionLabel: string;
    onPress: () => void;
  }[] = [
    {
      key: 'notif',
      title: 'Notifications & outage alerts',
      subtitle: 'Required to warn you the instant grid power cuts or battery drops.',
      granted: notifOk,
      icon: <BellRing size={19} color={colors.warning} strokeWidth={1.9} />,
      iconBg: colors.warningFill,
      actionLabel: busy === 'notif' ? 'Requesting…' : 'Allow',
      onPress: grantNotifications,
    },
    ...(Platform.OS === 'android'
      ? [
          {
            key: 'exact',
            title: 'Exact alarm audio',
            subtitle: 'Ensures outage sirens ring immediately on Android 12+.',
            granted: exactAlarmOk,
            icon: <ShieldCheck size={19} color={colors.danger} strokeWidth={1.9} />,
            iconBg: colors.dangerFill,
            actionLabel: 'Set up',
            onPress: openExactAlarmSettings,
          },
          {
            key: 'battery',
            title: 'Unrestricted background',
            subtitle: 'Keeps monitoring alive when the screen is off.',
            granted: batteryOk,
            icon: <Battery size={19} color={colors.success} strokeWidth={1.9} />,
            iconBg: colors.successFill,
            actionLabel: 'Set up',
            onPress: openBatterySettings,
          },
        ]
      : []),
    {
      key: 'loc',
      title: 'Home zone location',
      subtitle: 'Optional. Mutes sirens automatically when you leave home.',
      optional: true,
      granted: locationBgOk,
      icon: <MapPin size={19} color={colors.info} strokeWidth={1.9} />,
      iconBg: colors.infoFill,
      actionLabel: busy === 'loc' ? 'Requesting…' : 'Enable',
      onPress: grantLocation,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <HorizonAura tone="solar" height={280} />

      <SafeAreaView style={styles.root}>
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <View
              style={[
                styles.emblemWrap,
                { backgroundColor: colors.surface1, borderColor: colors.brandBorder },
                shadows.raised as object,
              ]}
            >
              <SolarEmblem size={54} />
            </View>
            <Text style={[styles.title, { color: colors.textPrimary }]}>
              Set up outage alerts
            </Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Grant these permissions once so SolarGuard can detect power cuts and sound alarms reliably.
            </Text>
            <Badge
              label={Platform.OS === 'android' ? `${essentialCount} of 3 essential ready` : notifOk ? 'Ready' : '1 step remaining'}
              tone={essentialGranted ? 'success' : 'brand'}
              style={{ marginTop: Spacing.md }}
            />
          </View>

          <Card style={styles.listCard}>
            {items.map((item, idx) => (
              <React.Fragment key={item.key}>
                {idx > 0 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                <View style={styles.itemRow}>
                  <View style={[styles.iconChip, { backgroundColor: item.iconBg }]}>
                    {item.icon}
                  </View>
                  <View style={styles.itemCopy}>
                    <View style={styles.itemTitleRow}>
                      <Text style={[styles.itemTitle, { color: colors.textPrimary }]}>
                        {item.title}
                      </Text>
                      {item.optional ? (
                        <Text style={[styles.optionalTag, { color: colors.textDisabled }]}>
                          Optional
                        </Text>
                      ) : null}
                    </View>
                    <Text style={[styles.itemSub, { color: colors.textSecondary }]}>
                      {item.subtitle}
                    </Text>
                  </View>
                  {item.granted === true ? (
                    <View style={[styles.doneCircle, { backgroundColor: colors.successFill, borderColor: colors.successBorder }]}>
                      <Check size={14} color={colors.success} strokeWidth={2.5} />
                    </View>
                  ) : (
                    <Button
                      label={item.actionLabel}
                      size="sm"
                      variant={item.optional ? 'secondary' : 'primary'}
                      disabled={busy !== null}
                      onPress={item.onPress}
                    />
                  )}
                </View>
              </React.Fragment>
            ))}
          </Card>

          <View style={styles.footer}>
            <Button
              label={primaryLabel}
              full
              onPress={handlePrimaryAction}
              disabled={busy !== null}
              testID="onboarding-primary-btn"
            />
            {!essentialGranted ? (
              <Pressable
                onPress={() => {
                  haptics.selection();
                  onDone();
                }}
                hitSlop={10}
                style={styles.skipBtn}
                accessibilityRole="button"
                accessibilityLabel="Set up later"
              >
                <Text style={[styles.skipText, { color: colors.textSecondary }]}>
                  Skip for now
                </Text>
              </Pressable>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: PAGE_GUTTER,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing['2xl'],
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  hero: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  emblemWrap: {
    width: 82,
    height: 82,
    borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  title: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['2xl'] + 2,
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: Spacing.xs,
    maxWidth: 320,
  },
  listCard: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.base,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md + 2,
  },
  iconChip: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCopy: {
    flex: 1,
  },
  itemTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  itemTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm + 0.5,
  },
  optionalTag: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: 11,
  },
  itemSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  doneCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
  },
  footer: {
    marginTop: Spacing.xl,
    gap: Spacing.sm,
    alignItems: 'center',
  },
  skipBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
    minHeight: 40,
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
  },
});
