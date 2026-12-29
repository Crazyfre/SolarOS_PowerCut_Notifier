// SolarGuard Design System — Typography
// Fonts are loaded at the App root via useFonts (see App.tsx).
// Space Grotesk: display/headlines/hero numerals (instrument identity)
// Inter: body, sentence-case section titles, controls (readability workhorse)
// IBM Plex Mono: live telemetry values, timers, diagnostics (tabular data only)

import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { SpaceGrotesk_500Medium } from '@expo-google-fonts/space-grotesk/500Medium';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { IBMPlexMono_400Regular } from '@expo-google-fonts/ibm-plex-mono/400Regular';
import { IBMPlexMono_500Medium } from '@expo-google-fonts/ibm-plex-mono/500Medium';

export const FontResources = {
  'Inter-Regular': Inter_400Regular,
  'Inter-Medium': Inter_500Medium,
  'Inter-SemiBold': Inter_600SemiBold,
  'Inter-Bold': Inter_700Bold,
  'Grotesk-Medium': SpaceGrotesk_500Medium,
  'Grotesk-Bold': SpaceGrotesk_700Bold,
  'PlexMono-Regular': IBMPlexMono_400Regular,
  'PlexMono-Medium': IBMPlexMono_500Medium,
};

export const Typography = {
  fontFamily: {
    regular: 'Inter-Regular',
    medium: 'Inter-Medium',
    semiBold: 'Inter-SemiBold',
    bold: 'Inter-Bold',

    display: 'Grotesk-Medium',
    displayBold: 'Grotesk-Bold',

    mono: 'PlexMono-Regular',
    monoMedium: 'PlexMono-Medium',
  },

  fontSize: {
    xs: 12,
    sm: 13.5,
    base: 15,
    lg: 17,
    xl: 20,
    '2xl': 25,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
  },

  lineHeight: {
    tight: 1.18,
    normal: 1.45,
    relaxed: 1.65,
  },

  tracking: {
    tight: -0.6,
    normal: 0,
    label: 0.15,
    wide: 0.6,
  },
};

export const TextStyles = {
  // Calm sentence-case section label (replaces noisy ALL-CAPS chrome)
  label: {
    fontFamily: Typography.fontFamily.semiBold,
    fontSize: Typography.fontSize.sm,
    letterSpacing: -0.1,
  },
  // Live telemetry numerals — tabular so values never jitter
  numeric: {
    fontFamily: Typography.fontFamily.monoMedium,
    fontVariant: ['tabular-nums'] as const,
  },
  // Hero instrument figures (SoC %, monthly savings)
  heroFigure: {
    fontFamily: Typography.fontFamily.displayBold,
    fontSize: Typography.fontSize['4xl'],
    letterSpacing: -1.2,
    fontVariant: ['tabular-nums'] as const,
  },
};
