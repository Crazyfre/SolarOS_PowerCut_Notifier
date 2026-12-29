// AboutScreen — Clean identity medallion, single interactive version pill
// (preserving the 7-tap developer unlock), single-surface resource list,
// and quiet disclaimer footer.

import React, { useRef } from 'react';
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  ToastAndroid,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme, Typography, Spacing, PAGE_GUTTER, BorderRadius } from '../theme';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import packageJson from '../../package.json';
import {
  Card,
  HeaderAction,
  HorizonAura,
  ScreenHeader,
  SectionHeader,
} from '../components/ui';
import { ArrowLeft, ChevronRight, GitBranch, Scale, ShieldCheck } from '../components/icons';
import { SolarEmblem } from '../components/icons/solar';
import { haptics } from '../utils/haptics';

type RootStackParamList = {
  About: undefined;
};
type NavigationProp = StackNavigationProp<RootStackParamList, 'About'>;

export function AboutScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { colors, shadows } = useTheme();
  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef(0);

  const handleVersionTap = async () => {
    haptics.selection();
    const now = Date.now();
    if (now - lastTapTimeRef.current > 3000) {
      tapCountRef.current = 0;
    }
    lastTapTimeRef.current = now;
    tapCountRef.current += 1;
    const newCount = tapCountRef.current;

    if (newCount >= 7) {
      tapCountRef.current = 0;
      const wasUnlocked = (await AsyncStorage.getItem('sg_dev_options_unlocked')) === 'true';
      const willUnlock = !wasUnlocked;
      await AsyncStorage.setItem('sg_dev_options_unlocked', willUnlock ? 'true' : 'false');
      haptics.success();
      const msg = willUnlock ? 'Developer options enabled.' : 'Developer options disabled.';
      if (Platform.OS === 'android') {
        ToastAndroid.show(msg, ToastAndroid.LONG);
      } else {
        Alert.alert(willUnlock ? 'Developer mode' : 'Developer mode disabled', msg);
      }
      return;
    }

    if (newCount >= 3) {
      const steps = 7 - newCount;
      const msg = `${steps} more tap${steps > 1 ? 's' : ''} to toggle developer options.`;
      if (Platform.OS === 'android') {
        ToastAndroid.show(msg, ToastAndroid.SHORT);
      }
    }
  };

  const links = [
    {
      label: 'GitHub repository',
      subtitle: 'Source code and release builds',
      icon: <GitBranch size={17} color={colors.textPrimary} strokeWidth={1.85} />,
      chipBg: colors.surface2,
      url: 'https://github.com/Crazyfre/SolarOS_PowerCut_Notifier',
    },
    {
      label: 'Privacy policy',
      subtitle: 'How SolarGuard handles credentials and location',
      icon: <ShieldCheck size={17} color={colors.success} strokeWidth={1.85} />,
      chipBg: colors.successFill,
      url: 'https://github.com/Crazyfre/SolarOS_PowerCut_Notifier/blob/master/PRIVACY.md',
    },
    {
      label: 'Open-source licenses',
      subtitle: 'MIT license and notices',
      icon: <Scale size={17} color={colors.info} strokeWidth={1.85} />,
      chipBg: colors.infoFill,
      url: 'https://github.com/Crazyfre/SolarOS_PowerCut_Notifier/blob/master/LICENSE',
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <HorizonAura tone="brand" height={260} />

      <ScreenHeader
        transparent
        title="About"
        left={
          <HeaderAction
            onPress={() => navigation.goBack()}
            icon={<ArrowLeft size={19} color={colors.textPrimary} strokeWidth={1.9} />}
            accessibilityLabel="Go back"
          />
        }
      />

      <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.root}>
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.identity}>
            <View
              style={[
                styles.medallion,
                { backgroundColor: colors.surface1, borderColor: colors.brandBorder },
                shadows.raised as object,
              ]}
            >
              <SolarEmblem size={64} />
            </View>
            <Text style={[styles.appTitle, { color: colors.textPrimary }]}>SolarGuard</Text>
            <Pressable
              onPress={handleVersionTap}
              accessibilityLabel="App version"
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.versionPill,
                {
                  backgroundColor: colors.surface1,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                },
                shadows.card as object,
              ]}
            >
              <Text style={[styles.versionText, { color: colors.textSecondary }]}>
                Version {packageJson.version}
              </Text>
            </Pressable>
            <Text style={[styles.tagline, { color: colors.textSecondary }]}>
              Independent companion for monitoring SolarOS inverters and grid outages.
            </Text>
          </View>

          <SectionHeader title="Resources" />
          <Card style={styles.linksCard}>
            {links.map((link, i) => (
              <React.Fragment key={link.label}>
                {i > 0 ? <View style={[styles.linkDivider, { backgroundColor: colors.divider }]} /> : null}
                <Pressable
                  style={({ pressed }) => [styles.linkRow, pressed && { opacity: 0.72 }]}
                  onPress={() => {
                    haptics.light();
                    Linking.openURL(link.url).catch(() => {});
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={link.label}
                >
                  <View style={[styles.linkIcon, { backgroundColor: link.chipBg }]}>
                    {link.icon}
                  </View>
                  <View style={styles.linkCopy}>
                    <Text style={[styles.linkTitle, { color: colors.textPrimary }]}>{link.label}</Text>
                    <Text style={[styles.linkSub, { color: colors.textSecondary }]}>{link.subtitle}</Text>
                  </View>
                  <ChevronRight size={17} color={colors.textDisabled} strokeWidth={1.85} />
                </Pressable>
              </React.Fragment>
            ))}
          </Card>

          <Text style={[styles.footerNote, { color: colors.textDisabled }]}>
            Not affiliated with or endorsed by SolarOS. Intended for personal and educational use.
          </Text>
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
    paddingHorizontal: PAGE_GUTTER,
    paddingTop: Spacing.lg,
    paddingBottom: Spacing['3xl'],
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  identity: {
    alignItems: 'center',
    marginBottom: Spacing.xl,
  },
  medallion: {
    width: 98,
    height: 98,
    borderRadius: 32,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.base,
  },
  appTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['2xl'] + 2,
    letterSpacing: -0.7,
  },
  versionPill: {
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    marginTop: Spacing.sm,
  },
  versionText: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontSize: Typography.fontSize.xs,
  },
  tagline: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginTop: Spacing.md,
  },
  linksCard: {
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.base,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    minHeight: 60,
  },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkCopy: {
    flex: 1,
  },
  linkTitle: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.base,
  },
  linkSub: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.xs,
    marginTop: 1,
  },
  linkDivider: {
    height: 1,
  },
  footerNote: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 17,
    marginTop: Spacing.xl,
    paddingHorizontal: Spacing.base,
  },
});
