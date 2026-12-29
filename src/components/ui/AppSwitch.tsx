// AppSwitch — themed Switch wrapper with subtle haptic selection feedback.

import React from 'react';
import { Switch } from 'react-native';
import { useTheme } from '../../theme';
import { haptics } from '../../utils/haptics';

interface AppSwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  accessibilityLabel?: string;
  testID?: string;
}

export function AppSwitch({ value, onValueChange, accessibilityLabel, testID }: AppSwitchProps) {
  const { colors, dark } = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={(next) => {
        haptics.selection();
        onValueChange(next);
      }}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      trackColor={{
        false: dark ? colors.surface3 : colors.borderStrong,
        true: colors.brand,
      }}
      thumbColor={value ? '#FFFFFF' : dark ? colors.textSecondary : '#FFFFFF'}
      ios_backgroundColor={dark ? colors.surface3 : colors.borderStrong}
    />
  );
}
