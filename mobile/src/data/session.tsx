import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { palettes, type ThemeColors, type ThemeMode } from '@/theme/tokens';
import { api, type SummaryResponse, type UserProfile } from './api';
import { clearCache, loadCachedSummary, saveCachedSummary } from './cache';
import { clearReminders, getReminderPreference, syncReminders } from './reminders';

const TOKEN_KEY = 'cashflow_session_token';
const USER_KEY = 'cashflow_session_user';
const THEME_KEY = 'cashflow_theme_mode';

async function readStored(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function writeStored(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}

interface SessionContextValue {
  ready: boolean;
  token: string | null;
  user: UserProfile | null;
  summary: SummaryResponse | null;
  isOffline: boolean;
  lastSyncedAt: string | null;
  themeMode: ThemeMode;
  colors: ThemeColors;
  toggleTheme: () => void;
  refresh: () => Promise<void>;
  signInWithToken: (token: string, user: UserProfile) => Promise<SummaryResponse | null>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [isOffline, setIsOffline] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const sessionGeneration = useRef(0);

  const refreshWithToken = useCallback(async (activeToken: string, activeUserId?: string): Promise<SummaryResponse | null> => {
    const generation = sessionGeneration.current;
    try {
      const me = activeUserId ? null : await api.getMe(activeToken);
      if (generation !== sessionGeneration.current) return null;
      if (me) {
        setUser(me);
        void writeStored(USER_KEY, JSON.stringify(me));
      }
      const uid = activeUserId || me?.id;
      const sum = await api.getSummary(activeToken);
      if (generation !== sessionGeneration.current) return null;
      setSummary(sum);
      setIsOffline(false);
      const now = new Date().toISOString();
      setLastSyncedAt(now);
      if (uid) await saveCachedSummary(uid, sum);
      if (generation !== sessionGeneration.current) return null;
      if (uid) {
        const preference = await getReminderPreference(uid);
        if (generation !== sessionGeneration.current) return null;
        await syncReminders(uid, sum.pendingCommitments, preference).catch(() => {});
      }
      return sum;
    } catch {
      if (generation !== sessionGeneration.current) return null;
      setIsOffline(true);
      if (activeUserId) {
        const cached = await loadCachedSummary(activeUserId);
        if (cached) {
          setSummary(cached.summary);
          setLastSyncedAt(cached.updatedAt);
          return cached.summary;
        }
      }
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      const [storedToken, storedUserJson, storedTheme] = await Promise.all([
        readStored(TOKEN_KEY),
        readStored(USER_KEY),
        readStored(THEME_KEY),
      ]);
      if (storedTheme === 'dark' || storedTheme === 'light') {
        setThemeMode(storedTheme);
      }
      if (storedToken) {
        setToken(storedToken);
        let cachedUser: UserProfile | null = null;
        if (storedUserJson) {
          try {
            cachedUser = JSON.parse(storedUserJson) as UserProfile;
          } catch {
            cachedUser = null;
          }
        }
        if (cachedUser?.id) {
          setUser(cachedUser);
          const cached = await loadCachedSummary(cachedUser.id).catch(() => null);
          if (cached) {
            setSummary(cached.summary);
            setLastSyncedAt(cached.updatedAt);
          }
          setReady(true);
          void refreshWithToken(storedToken, cachedUser.id);
          return;
        }
        await refreshWithToken(storedToken);
      }
      setReady(true);
    })().catch(() => {
      setIsOffline(true);
      setReady(true);
    });
  }, [refreshWithToken]);

  const refresh = useCallback(async () => {
    if (!token) return;
    await refreshWithToken(token, user?.id);
  }, [token, user?.id, refreshWithToken]);

  const signInWithToken = useCallback(
    async (newToken: string, newUser: UserProfile): Promise<SummaryResponse | null> => {
      sessionGeneration.current += 1;
      await clearReminders().catch(() => {});
      await Promise.all([
        writeStored(TOKEN_KEY, newToken),
        writeStored(USER_KEY, JSON.stringify(newUser)),
      ]);
      setToken(newToken);
      setUser(newUser);
      return await refreshWithToken(newToken, newUser.id);
    },
    [refreshWithToken]
  );

  const signOut = useCallback(async () => {
    sessionGeneration.current += 1;
    await clearReminders().catch(() => {});
    await Promise.all([
      writeStored(TOKEN_KEY, null),
      writeStored(USER_KEY, null),
    ]);
    await clearCache();
    setToken(null);
    setUser(null);
    setSummary(null);
    setIsOffline(false);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      void writeStored(THEME_KEY, next);
      return next;
    });
  }, []);

  return (
    <SessionContext.Provider
      value={{
        ready,
        token,
        user,
        summary,
        isOffline,
        lastSyncedAt,
        themeMode,
        colors: palettes[themeMode],
        toggleTheme,
        refresh,
        signInWithToken,
        signOut,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
