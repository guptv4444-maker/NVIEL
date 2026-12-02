import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { Sun, Moon, Check, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { triggerHaptic } from './deviceNativeFeatures';

export type ThemeMode = 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';

interface ThemeContextType {
  mode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  isDark: boolean;
  isDarkMode: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  setDarkMode: (enabled: boolean) => void;
  toggleTheme: () => void;
  applyThemeDirectly: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType>({
  mode: 'light',
  resolvedTheme: 'light',
  isDark: false,
  isDarkMode: false,
  setThemeMode: () => {},
  setDarkMode: () => {},
  toggleTheme: () => {},
  applyThemeDirectly: () => {},
});

export const ThemeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [mode, setModeState] = useState<ThemeMode>(() => {
    try {
      const isExplicitDark = localStorage.getItem('nviel_user_explicit_dark') === 'true';
      if (isExplicitDark) {
        return 'dark';
      }
    } catch (e) {}
    return 'light'; // Clean high-contrast daylight light mode default
  });

  const isDark = mode === 'dark';
  const resolvedTheme: ResolvedTheme = isDark ? 'dark' : 'light';

  // Apply dark class and theme attributes directly to HTML and Body
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;
    const body = document.body;

    if (isDark) {
      root.classList.add('dark');
      body.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      body.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [isDark]);

  // Instant direct application
  const applyThemeDirectly = (newMode: ThemeMode) => {
    triggerHaptic('medium');
    setModeState(newMode);
    try {
      localStorage.setItem('nviel_theme_mode', newMode);
      if (newMode === 'dark') {
        localStorage.setItem('nviel_user_explicit_dark', 'true');
      } else {
        localStorage.removeItem('nviel_user_explicit_dark');
      }
    } catch (e) {}
  };

  const setThemeMode = (newMode: ThemeMode) => {
    applyThemeDirectly(newMode);
  };

  const setDarkMode = (enabled: boolean) => {
    applyThemeDirectly(enabled ? 'dark' : 'light');
  };

  const toggleTheme = () => {
    applyThemeDirectly(isDark ? 'light' : 'dark');
  };

  return (
    <ThemeContext.Provider
      value={{
        mode,
        resolvedTheme,
        isDark,
        isDarkMode: isDark,
        setThemeMode,
        setDarkMode,
        toggleTheme,
        applyThemeDirectly,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);


