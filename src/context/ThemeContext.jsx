import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_STORAGE_KEY = 'ChatAppTheme';

export const darkColors = {
  background: '#0b141a',
  chatBackground: '#0b141a',
  surface: '#1f2c34',
  surfaceAlt: '#111b21',
  bubbleMe: '#005c4b',
  bubbleThem: '#202c33',
  text: '#ffffff',
  textSecondary: '#8696a0',
  border: '#1a2730',
  borderStrong: '#2a3942',
  accent: '#25d366',
  accentSoft: '#103529',
  accentText: '#a8f5c8',
  badgeBg: '#102820',
  iconTint: '#ffffff',
  iconMuted: '#8696a0',
  iconCircleBg: '#1e293b',
  statusBarStyle: 'light-content',
  authBg: '#0f172a',
  authCard: '#1e293b',
  authInput: '#334155',
  dangerBg: '#1c1517',
  dangerBorder: '#7f1d1d',
  danger: '#ef4444',
  overlay: 'rgba(0,0,0,0.7)',
  menuBg: '#202c33',
  chipBg: '#1f2c34',
  selectedRow: '#102820',
  tabLabelInactive: '#94a3b8',
  avatarBorder: '#64748b',
  onAccent: '#0b141a',
  tickGray: '#8696a0',
  tickBlue: '#53bdeb',
};

export const lightColors = {
  background: '#ffffff',
  chatBackground: '#efeae2',
  surface: '#f0f2f5',
  surfaceAlt: '#e9edef',
  bubbleMe: '#d9fdd3',
  bubbleThem: '#ffffff',
  text: '#111b21',
  textSecondary: '#667781',
  border: '#e9edef',
  borderStrong: '#d1d7db',
  accent: '#25d366',
  accentSoft: '#d9fdd3',
  accentText: '#008069',
  badgeBg: '#e7fce3',
  iconTint: '#111b21',
  iconMuted: '#54656f',
  iconCircleBg: '#f0f2f5',
  statusBarStyle: 'dark-content',
  authBg: '#f0f2f5',
  authCard: '#ffffff',
  authInput: '#f0f2f5',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  danger: '#dc2626',
  overlay: 'rgba(0,0,0,0.45)',
  menuBg: '#ffffff',
  chipBg: '#f0f2f5',
  selectedRow: '#e7fce3',
  tabLabelInactive: '#667781',
  avatarBorder: '#cbd5e1',
  onAccent: '#ffffff',
  tickGray: '#667781',
  tickBlue: '#53bdeb',
};

const ThemeContext = createContext({
  theme: 'dark',
  isDark: true,
  colors: darkColors,
  toggleTheme: () => {},
  setTheme: () => {},
});

export const ThemeProvider = ({ children }) => {
  const [theme, setThemeState] = useState('dark');

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (savedTheme === 'light' || savedTheme === 'dark') {
          setThemeState(savedTheme);
        }
      } catch (err) {
        console.log('Failed to load theme preference:', err);
      }
    };
    loadTheme();
  }, []);

  const setTheme = async (newTheme) => {
    if (newTheme !== 'light' && newTheme !== 'dark') return;
    setThemeState(newTheme);
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch (err) {
      console.log('Failed to save theme preference:', err);
    }
  };

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      colors: theme === 'dark' ? darkColors : lightColors,
      toggleTheme,
      setTheme,
    }),
    [theme]
  );

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ThemeContext);
