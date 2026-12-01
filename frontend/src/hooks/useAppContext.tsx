import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';
import type { AppSettings } from '../types';

interface AppContextValue {
  theme: 'dark' | 'light';
  setTheme: (theme: 'dark' | 'light') => void;
  settings: AppSettings | null;
  refreshSettings: () => Promise<void>;
  unreadNotifications: number;
  refreshUnreadCount: () => Promise<void>;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  backendOnline: boolean;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<'dark' | 'light'>('dark');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [globalSearch, setGlobalSearch] = useState('');
  const [backendOnline, setBackendOnline] = useState(true);

  const applyTheme = useCallback((next: 'dark' | 'light') => {
    setThemeState(next);
    const root = document.documentElement;
    if (next === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const s = await api.getSettings();
      setSettings(s);
      applyTheme(s.theme || 'dark');
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    }
  }, [applyTheme]);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const stats = await api.getDashboardStats();
      setUnreadNotifications(stats.metrics.unread_notifications);
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    refreshSettings();
    refreshUnreadCount();
  }, [refreshSettings, refreshUnreadCount]);

  return (
    <AppContext.Provider
      value={{
        theme,
        setTheme: applyTheme,
        settings,
        refreshSettings,
        unreadNotifications,
        refreshUnreadCount,
        globalSearch,
        setGlobalSearch,
        backendOnline,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext must be used inside AppProvider');
  return ctx;
}
