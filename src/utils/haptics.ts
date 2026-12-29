// Tactile haptic feedback helper wrapping expo-haptics.
// Gracefully no-ops on web, headless tests, or devices without haptics.

import { Platform } from 'react-native';

let Haptics: typeof import('expo-haptics') | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  Haptics = require('expo-haptics');
} catch {
  Haptics = null;
}

const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

export const haptics = {
  /** Subtle tick for tab switches, segmented controls, and switches */
  selection() {
    if (!enabled || !Haptics) return;
    Haptics.selectionAsync().catch(() => {});
  },
  /** Light physical tap for primary buttons and expandable cards */
  light() {
    if (!enabled || !Haptics) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  },
  /** Confirmation feedback for Save / successful login */
  success() {
    if (!enabled || !Haptics) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  },
  /** Warning feedback for critical alarm actions */
  warning() {
    if (!enabled || !Haptics) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  },
};
