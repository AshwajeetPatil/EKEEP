// src/theme/ThemeContext.tsx
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { initDatabase } from '../db/database';
import { getAppSetting, setAppSetting } from '../db/repository';
import { COLORS as LIGHT_PALETTE } from './tokens';

export type ThemeMode = 'light' | 'dark';

export const DARK_PALETTE = {
  ...LIGHT_PALETTE,
  bg: '#0B1120',
  surface: '#151E32',
  surfaceMuted: '#1F2A44',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#24314D',
  primary: '#F8FAFC',
  primaryAccent: '#7C72FF',
  primaryAccentLight: '#23274D',
  logoBlue: '#F8FAFC',
  dangerBg: '#3B1822',
  warningBg: '#3A2A12',
  successBg: '#123326',
};

interface ThemeContextValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  colors: typeof LIGHT_PALETTE;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: 'light',
  setMode: () => {},
  colors: LIGHT_PALETTE,
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>('light');

  useEffect(() => {
    let mounted = true;
    initDatabase()
      .then(() => getAppSetting('theme_mode'))
      .then((saved) => {
        if (mounted && (saved === 'dark' || saved === 'light')) {
          setModeState(saved);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const setMode = useCallback((nextMode: ThemeMode) => {
    setModeState(nextMode);
    initDatabase()
      .then(() => setAppSetting('theme_mode', nextMode))
      .catch(() => {});
  }, []);

  const colors = mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE;
  const value = useMemo(() => ({ mode, setMode, colors }), [mode, setMode, colors]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
