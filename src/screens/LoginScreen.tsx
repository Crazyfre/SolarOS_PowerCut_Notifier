// LoginScreen — Minimal, confident hardware companion onboarding.
// Warm sunlit HorizonAura, bespoke SolarEmblem, recessed inputs with password
// visibility toggle, inline button loading (zero height jump), no filler pills.

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Pressable,
} from 'react-native';
import { useTheme, Typography, Spacing, PAGE_GUTTER, BorderRadius } from '../theme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { loginWithPassword } from '../api/auth';
import { fetchStations } from '../api/solar';
import { useApp } from '../context/AppContext';
import { requestNotificationPermissions } from '../services/notifications';
import { Button, HorizonAura, Input, Sheet, SheetRowProps } from '../components/ui';
import {
  Building2,
  Eye,
  EyeOff,
  House,
  Lock,
  TriangleAlert,
  Zap,
} from '../components/icons';
import { SolarEmblem } from '../components/icons/solar';
import { haptics } from '../utils/haptics';

interface Station {
  id: string;
  name: string;
}

export function LoginScreen() {
  const { login } = useApp();
  const { colors, shadows } = useTheme();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState<string | null>(null);

  const [pendingStations, setPendingStations] = useState<Station[]>([]);
  const [pendingTokens, setPendingTokens] = useState<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
    token_type: string;
  } | null>(null);
  const [showPicker, setShowPicker] = useState(false);

  const completeLogin = async (
    tokens: NonNullable<typeof pendingTokens>,
    stationId: string,
  ) => {
    setShowPicker(false);
    setIsLoading(true);
    setLoadingStep('Setting up…');
    try {
      await requestNotificationPermissions().catch((err) =>
        console.warn('Notification setup unavailable:', err),
      );
      await login(tokens, stationId, email.trim());
      haptics.success();
      setPendingTokens(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete sign in. Try again.');
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      setError('Enter both your email and password.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      setLoadingStep('Signing in…');
      const tokens = await loginWithPassword(email.trim(), password);

      setLoadingStep('Finding stations…');
      const stations = await fetchStations(tokens.access_token);

      if (stations.length === 0) {
        setError('No stations found on this account. Confirm your SolarOS account has a registered system.');
        setIsLoading(false);
        return;
      }

      if (stations.length === 1) {
        await completeLogin(tokens, stations[0].id);
      } else {
        setPendingTokens(tokens);
        setPendingStations(stations);
        setIsLoading(false);
        setShowPicker(true);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      if (msg.includes('401') || msg.includes('Unauthorized') || msg.toLowerCase().includes('password')) {
        setError('Incorrect email or password.');
      } else if (msg.includes('Network') || msg.includes('ECONNREFUSED')) {
        setError('Connection failed. Check your internet and try again.');
      } else if (msg === 'AUTH_REQUIRED') {
        setError('Session expired. Try signing in again.');
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
      setLoadingStep('');
    }
  };

  const stationIcon = (name: string) => {
    if (name.includes('Home')) return <House size={19} color={colors.brand} strokeWidth={1.85} />;
    if (name.includes('Office')) return <Building2 size={19} color={colors.brand} strokeWidth={1.85} />;
    return <Zap size={19} color={colors.brand} strokeWidth={1.85} />;
  };

  const sheetRows: SheetRowProps[] = pendingStations.map((s) => ({
    id: s.id,
    title: s.name,
    subtitle: `Station ${s.id}`,
    icon: stationIcon(s.name),
    onPress: () => {
      if (pendingTokens) completeLogin(pendingTokens, s.id);
    },
  }));

  return (
    <>
      <View style={[styles.root, { backgroundColor: colors.background }]}>
        <HorizonAura tone="solar" height={320} />

        <SafeAreaView style={styles.root}>
          <KeyboardAvoidingView
            style={styles.root}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <ScrollView
              contentContainerStyle={styles.scroll}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {/* Brand Emblem & Title */}
              <View style={styles.heroSection}>
                <View
                  style={[
                    styles.emblemHalo,
                    { backgroundColor: colors.surface1, borderColor: colors.brandBorder },
                    shadows.raised as object,
                  ]}
                >
                  <SolarEmblem size={58} />
                </View>
                <Text style={[styles.appName, { color: colors.textPrimary }]}>SolarGuard</Text>
                <Text style={[styles.tagline, { color: colors.textSecondary }]}>
                  Real-time solar telemetry & outage guard
                </Text>
              </View>

              {/* Elevated Auth Stage Card */}
              <View
                style={[
                  styles.card,
                  { backgroundColor: colors.surface1, borderColor: colors.border },
                  shadows.raised as object,
                ]}
              >
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                  Connect your inverter
                </Text>
                <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
                  Sign in with your SolarOS account to start monitoring.
                </Text>

                <Input
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@example.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading}
                  accessibilityLabel="Email address input"
                  testID="email-input"
                  style={{ marginBottom: Spacing.base }}
                />

                <Input
                  label="Password"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading}
                  accessibilityLabel="Password input"
                  testID="password-input"
                  rightAccessory={
                    <Pressable
                      onPress={() => {
                        haptics.selection();
                        setShowPassword((prev) => !prev);
                      }}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? (
                        <EyeOff size={18} color={colors.textSecondary} strokeWidth={1.85} />
                      ) : (
                        <Eye size={18} color={colors.textSecondary} strokeWidth={1.85} />
                      )}
                    </Pressable>
                  }
                />

                {error ? (
                  <View
                    style={[
                      styles.errorBox,
                      { backgroundColor: colors.dangerFill, borderColor: colors.dangerBorder },
                    ]}
                  >
                    <TriangleAlert size={16} color={colors.dangerText} strokeWidth={2} />
                    <Text style={[styles.errorText, { color: colors.dangerText }]}>{error}</Text>
                  </View>
                ) : null}

                <Button
                  label="Sign in"
                  loadingLabel={loadingStep || 'Signing in…'}
                  loading={isLoading}
                  onPress={handleLogin}
                  icon={<Zap size={16} color={colors.textInverse} strokeWidth={2} />}
                  full
                  style={{ marginTop: Spacing.lg }}
                  accessibilityLabel="Connect to SolarOS"
                  testID="login-button"
                />

                <View style={styles.securityRow}>
                  <Lock size={12} color={colors.textDisabled} strokeWidth={1.85} />
                  <Text style={[styles.securityNote, { color: colors.textDisabled }]}>
                    SHA-256 hashed in transit. Never stored locally.
                  </Text>
                </View>
              </View>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </View>

      {showPicker && pendingTokens ? (
        <Sheet
          visible={showPicker}
          title="Select your station"
          subtitle="Multiple stations found on this account"
          onClose={() => {
            setShowPicker(false);
            setPendingTokens(null);
            setPendingStations([]);
          }}
          rows={sheetRows}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: PAGE_GUTTER,
    paddingVertical: Spacing['2xl'],
    justifyContent: 'center',
  },
  heroSection: {
    alignItems: 'center',
    marginBottom: Spacing['2xl'],
  },
  emblemHalo: {
    width: 88,
    height: 88,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  appName: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['3xl'],
    letterSpacing: -0.9,
  },
  tagline: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    marginTop: 4,
    textAlign: 'center',
  },
  card: {
    borderRadius: BorderRadius.stage,
    borderWidth: 1,
    padding: Spacing.xl,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
  },
  cardTitle: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize.xl,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  cardSubtitle: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: Typography.fontSize.sm,
    marginBottom: Spacing.xl,
    lineHeight: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    padding: Spacing.md,
    marginTop: Spacing.md,
  },
  errorText: {
    fontFamily: Typography.fontFamily.medium,
    fontSize: Typography.fontSize.sm,
    flex: 1,
    lineHeight: 19,
  },
  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: Spacing.base,
  },
  securityNote: {
    fontFamily: Typography.fontFamily.regular,
    fontSize: 11.5,
  },
});
