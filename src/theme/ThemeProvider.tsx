// SolarGuard Design System — ThemeProvider
// Resolves settings.themeMode ('system' | 'light' | 'dark' | 'amoled') with
// legacy fallback to settings.amoledTheme, plus a live preview override so
// Settings can preview themes instantaneously before saving.

import React, { createContext, useContext, useMemo, useState, useEffect } from 'react';
import { StatusBar, useColorScheme } from 'react-native';
import type { AppTheme, ThemeMode } from './types';
import { lightTheme } from './light';
import { darkTheme } from './dark';
import { amoledTheme } from './amoled';
import { useApp } from '../context/AppContext';

interface ThemeControlValue {
  mode: ThemeMode;
  resolved: AppTheme['name'];
  setPreviewMode: (mode: ThemeMode | null) => void;
}

const ThemeContext = createContext<AppTheme>(darkTheme);
const ThemeControlContext = createContext<ThemeControlValue>({
  mode: 'system',
  resolved: 'light',
  setPreviewMode: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { settings } = useApp();
  const systemScheme = useColorScheme();
  const [previewMode, setPreviewMode] = useState<ThemeMode | null>(null);

  const persistedMode: ThemeMode = settings?.themeMode
    ? settings.themeMode
    : settings?.amoledTheme
      ? 'amoled'
      : 'system';

  // Clear preview once persisted settings match
  useEffect(() => {
    setPreviewMode(null);
  }, [persistedMode]);

  const effectiveMode: ThemeMode = previewMode ?? persistedMode;

  const theme = useMemo<AppTheme>(() => {
    if (effectiveMode === 'light') return lightTheme;
    if (effectiveMode === 'dark') return darkTheme;
    if (effectiveMode === 'amoled') return amoledTheme;
    return systemScheme === 'dark' ? darkTheme : lightTheme;
  }, [effectiveMode, systemScheme]);

  const control = useMemo<ThemeControlValue>(
    () => ({
      mode: effectiveMode,
      resolved: theme.name,
      setPreviewMode,
    }),
    [effectiveMode, theme.name],
  );

  return (
    <ThemeContext.Provider value={theme}>
      <ThemeControlContext.Provider value={control}>
        <StatusBar
          barStyle={theme.dark ? 'light-content' : 'dark-content'}
          backgroundColor={theme.colors.background}
        />
        {children}
      </ThemeControlContext.Provider>
    </ThemeContext.Provider>
  );
}

export function useTheme(): AppTheme {
  return useContext(ThemeContext);
}

export function useThemeControl(): ThemeControlValue {
  return useContext(ThemeControlContext);
}
