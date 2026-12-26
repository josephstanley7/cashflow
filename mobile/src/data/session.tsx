import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import { ThemeWipeOverlay, ToastProvider } from '@/components/ui/MotionPrimitives';
import { palettes, type ThemeColors, type ThemeMode, type ThemePreference } from '@/theme/tokens';
import { api, ApiError, type SummaryResponse, type UserProfile } from './api';
import { clearAppLock, getAppLockRecord } from './app-lock';
import { clearCache, loadCachedSummary, saveCachedSummary, syncCategoriesWithServer } from './cache';
import { clearReminders, getReminderPreference, syncReminders } from './reminders';
import { monthEnd, reservedAmount, reservedItems } from './estimate';
import { defaultEstimate, loadEstimatePreference, saveEstimatePreference, type EstimatePreference } from './estimate-preference';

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
  estimatePreference: EstimatePreference;
  setEstimatePreference: (value: EstimatePreference) => Promise<void>;
  isOffline: boolean;
  lastSyncedAt: string | null;
  themeMode: ThemeMode;
  themePreference: ThemePreference;
  colors: ThemeColors;
  hasPinLock: boolean;
  biometricsEnabled: boolean;
  isLocked: boolean;
  tourActive: boolean;
  startTour: () => void;
  endTour: () => void;
  refreshLockState: () => Promise<void>;
  unlockApp: () => void;
  forgotPinSignOut: () => Promise<void>;
  setThemePreference: (pref: ThemePreference, origin?: { x: number; y: number }) => void;
  toggleTheme: (origin?: { x: number; y: number }) => void;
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
  const [estimateState, setEstimateState] = useState<{ userId: string; value: EstimatePreference } | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    const userId = user.id;
    void loadEstimatePreference(userId).then((value) => { if (active) setEstimateState({ userId, value }); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);
  const estimatePreference = estimateState && user && estimateState.userId === user.id ? estimateState.value : defaultEstimate;
  const setEstimatePreference = async (value: EstimatePreference) => {
    if (!user?.id) return;
    await saveEstimatePreference(user.id, value);
    setEstimateState({ userId: user.id, value });
  };
  const through = estimatePreference.through && estimatePreference.through >= new Date().toISOString().slice(0, 10) ? estimatePreference.through : monthEnd();
  const reserved = summary ? reservedItems(summary.pendingCommitments, through).reduce((sum, item) => sum + reservedAmount(item), 0) + estimatePreference.reservePesewas : 0;
  const displaySummary = summary ? { ...summary, reservedPesewas: reserved, availablePesewas: summary.confirmedPesewas - reserved } : null;
  const [isOffline, setIsOffline] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const systemScheme = useColorScheme();
  const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');
  const themeMode: ThemeMode =
    themePreference === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themePreference;
  const [hasPinLock, setHasPinLock] = useState(false);
  const [biometricsEnabled, setBiometricsEnabledState] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const sessionGeneration = useRef(0);
  const backgroundAtRef = useRef<number | null>(null);

  const syncLockRecord = useCallback(async (uid: string | undefined, lockIfEnabled: boolean) => {
    if (!uid) {
      setHasPinLock(false);
      setBiometricsEnabledState(false);
      setIsLocked(false);
      return;
    }
    const record = await getAppLockRecord(uid).catch(() => null);
    setHasPinLock(Boolean(record));
    setBiometricsEnabledState(Boolean(record?.biometricsEnabled));
    if (lockIfEnabled && record) {
      setIsLocked(true);
    } else if (!record) {
      setIsLocked(false);
    }
  }, []);

  const refreshLockState = useCallback(async () => {
    await syncLockRecord(user?.id, false);
  }, [syncLockRecord, user?.id]);

  const refreshWithToken = useCallback(async (activeToken: string, activeUserId?: string): Promise<SummaryResponse | null> => {
    const generation = sessionGeneration.current;
    try {
      const me = await api.getMe(activeToken);
      if (generation !== sessionGeneration.current) return null;
      setUser(me);
      void writeStored(USER_KEY, JSON.stringify(me));
      const uid = me.id || activeUserId;
      const sum = await api.getSummary(activeToken);
      if (generation !== sessionGeneration.current) return null;
      setSummary(sum);
      setIsOffline(false);
      const now = new Date().toISOString();
      setLastSyncedAt(now);
      if (uid) await saveCachedSummary(uid, sum);
      if (generation !== sessionGeneration.current) return null;
      if (uid) {
        void syncCategoriesWithServer(
          uid,
          () => api.getCategories(activeToken),
          (kind, items) => api.saveCategories(activeToken, kind, items)
        );
        const preference = await getReminderPreference(uid);
        if (generation !== sessionGeneration.current) return null;
        await syncReminders(uid, sum.pendingCommitments, preference).catch(() => {});
      }
      return sum;
    } catch (err) {
      if (generation !== sessionGeneration.current) return null;
      if (err instanceof ApiError && err.status === 401) {
        sessionGeneration.current += 1;
        await clearReminders().catch(() => {});
        await Promise.all([
          writeStored(TOKEN_KEY, null),
          writeStored(USER_KEY, null),
        ]);
        await clearCache().catch(() => {});
        setToken(null);
        setUser(null);
        setSummary(null);
        setLastSyncedAt(null);
        setIsOffline(false);
        setTourActive(false);
        return null;
      }
      setIsOffline(true);
      if (activeUserId) {
        const cached = await loadCachedSummary(activeUserId);
        if (cached) {
          setSummary(cached.summary);
          setLastSyncedAt(cached.updatedAt);
          const preference = await getReminderPreference(activeUserId);
          if (generation === sessionGeneration.current) {
            await syncReminders(activeUserId, cached.summary.pendingCommitments, preference).catch(() => {});
          }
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
      if (storedTheme === 'dark' || storedTheme === 'light' || storedTheme === 'system') {
        setThemePreferenceState(storedTheme);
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
          const [cached] = await Promise.all([
            loadCachedSummary(cachedUser.id).catch(() => null),
            syncLockRecord(cachedUser.id, true),
          ]);
          if (cached) {
            setSummary(cached.summary);
            setLastSyncedAt(cached.updatedAt);
          }
          setReady(true);
          void refreshWithToken(storedToken, cachedUser.id);
          return;
        }
        const loaded = await refreshWithToken(storedToken);
        const me = loaded ? await api.getMe(storedToken).catch(() => null) : null;
        if (me?.id) {
          await syncLockRecord(me.id, true);
        }
      }
      setReady(true);
    })().catch(() => {
      setIsOffline(true);
      setReady(true);
    });
  }, [refreshWithToken, syncLockRecord]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        backgroundAtRef.current = Date.now();
      } else if (nextState === 'active') {
        const wentBgAt = backgroundAtRef.current;
        backgroundAtRef.current = null;
        if (wentBgAt !== null && Date.now() - wentBgAt >= 5000 && token && hasPinLock && !isLocked) {
          setIsLocked(true);
        }
      }
    });
    return () => sub.remove();
  }, [token, hasPinLock, isLocked]);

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
      await syncLockRecord(newUser.id, false);
      setIsLocked(false);
      return await refreshWithToken(newToken, newUser.id);
    },
    [refreshWithToken, syncLockRecord]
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
    setLastSyncedAt(null);
    setIsOffline(false);
    setHasPinLock(false);
    setBiometricsEnabledState(false);
    setIsLocked(false);
    setTourActive(false);
  }, []);

  const startTour = useCallback(() => {
    setTourActive(true);
  }, []);

  const endTour = useCallback(() => {
    setTourActive(false);
  }, []);

  const unlockApp = useCallback(() => {
    setIsLocked(false);
  }, []);

  const forgotPinSignOut = useCallback(async () => {
    if (user?.id) {
      await clearAppLock(user.id).catch(() => {});
    }
    await signOut();
  }, [signOut, user]);

  const [wipe, setWipe] = useState<{ key: number; x: number; y: number; color: string; targetMode: ThemeMode } | null>(null);
  const wipeKeyRef = useRef(1);
  const wipeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyThemePreference = useCallback(
    (nextPref: ThemePreference, origin?: { x: number; y: number }) => {
      void writeStored(THEME_KEY, nextPref);
      const nextMode: ThemeMode =
        nextPref === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : nextPref;
      if (wipeTimerRef.current) {
        clearTimeout(wipeTimerRef.current);
        wipeTimerRef.current = null;
      }
      if (origin && nextMode !== themeMode) {
        setWipe({ key: wipeKeyRef.current++, x: origin.x, y: origin.y, color: palettes[nextMode].canvas, targetMode: nextMode });
        wipeTimerRef.current = setTimeout(() => {
          setThemePreferenceState(nextPref);
          wipeTimerRef.current = null;
        }, 380);
      } else {
        setThemePreferenceState(nextPref);
      }
    },
    [systemScheme, themeMode]
  );

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: ThemeMode = themeMode === 'light' ? 'dark' : 'light';
      applyThemePreference(next, origin);
    },
    [applyThemePreference, themeMode]
  );

  return (
    <SessionContext.Provider
      value={{
        ready,
        token,
        user,
        summary: displaySummary,
        estimatePreference,
        setEstimatePreference,
        isOffline,
        lastSyncedAt,
        themeMode,
        themePreference,
        colors: palettes[themeMode],
        hasPinLock,
        biometricsEnabled,
        isLocked,
        tourActive,
        startTour,
        endTour,
        refreshLockState,
        unlockApp,
        forgotPinSignOut,
        setThemePreference: applyThemePreference,
        toggleTheme,
        refresh,
        signInWithToken,
        signOut,
      }}
    >
      <ToastProvider themeMode={themeMode}>
        {children}
        <ThemeWipeOverlay wipe={wipe} themeMode={themeMode} />
      </ToastProvider>
    </SessionContext.Provider>
  );
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
