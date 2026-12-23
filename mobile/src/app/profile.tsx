import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PinSetupModal } from '@/components/ui/AppLockScreen';
import { BottomNav, TabFade, PressScale, ScreenHeader, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { useToast } from '@/components/ui/MotionPrimitives';
import { api } from '@/data/api';
import { authenticateBiometric, getBiometricSupport, setBiometricsPreference, type BiometricSupport } from '@/data/app-lock';
import { useSession } from '@/data/session';
import { clearReminders, getReminderPermission, getReminderPreference, requestReminderPermission, saveReminderPreference, syncReminders } from '@/data/reminders';
import { fonts, type ThemePreference } from '@/theme/tokens';

const HOLD_DELETE_MS = 1800;

const THEME_CYCLE: ThemePreference[] = ['system', 'light', 'dark'];
const THEME_META: Record<ThemePreference, { label: string; icon: keyof typeof MaterialIcons.glyphMap }> = {
  system: { label: 'Auto', icon: 'brightness-auto' },
  light: { label: 'Light', icon: 'light-mode' },
  dark: { label: 'Dark', icon: 'dark-mode' },
};

const DELETE_REASONS = [
  'Too complicated to use',
  'Missing a feature I need',
  'Switching to another app',
  'Privacy or security concerns',
  'Just testing / no longer needed',
  'Other',
] as const;

function getInitials(name?: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : parts[0].slice(0, 2).toUpperCase();
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { ready, token, user, summary, colors, themeMode, themePreference, setThemePreference, hasPinLock, biometricsEnabled, refreshLockState, startTour, signOut } = useSession();
  const [pinModalMode, setPinModalMode] = useState<'setup' | 'change' | 'disable' | null>(null);
  const [bioSupport, setBioSupport] = useState<BiometricSupport>({ available: false, enrolled: false, label: 'Biometrics' });
  const [bioBusy, setBioBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { showToast } = useToast();
  const themeSwitchRef = useRef<React.ComponentRef<typeof View>>(null);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderHour, setReminderHour] = useState(9);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderPermissionDenied, setReminderPermissionDenied] = useState(false);
  const [reminderStatus, setReminderStatus] = useState('Remind me at 9:00 AM on the due date');
  const activeUserRef = useRef<string | undefined>(undefined);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState<string>('');
  const [deleteDetails, setDeleteDetails] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [holdingDelete, setHoldingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const holdProgress = useSharedValue(0);

  const holdFillStyle = useAnimatedStyle(() => ({
    width: `${holdProgress.get() * 100}%`,
  }));
  const userId = user?.id;

  const loadReminderState = useCallback(async (uid: string | undefined) => {
    if (!uid) {
      setRemindersEnabled(false);
      setReminderPermissionDenied(false);
      setReminderStatus('Remind me at 9:00 on the due date');
      return;
    }
    try {
      const [preference, granted] = await Promise.all([getReminderPreference(uid), getReminderPermission()]);
      if (activeUserRef.current !== uid) return;
      const active = preference.enabled && granted;
      setReminderHour(preference.hour);
      setRemindersEnabled(active);
      setReminderPermissionDenied(preference.enabled && !granted);
      if (preference.enabled && !granted) {
        setReminderStatus('Phone permission is off. Allow notifications in Android settings.');
      } else if (active) {
        setReminderStatus(`Reminders set for ${preference.hour}:00 on each upcoming due date.`);
      } else {
        setReminderStatus('Reminders are off.');
      }
    } catch {
      if (activeUserRef.current === uid) {
        setReminderStatus('Could not read reminder settings.');
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadReminderState(userId);
    }, [loadReminderState, userId])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadReminderState(userId);
    });
    return () => sub.remove();
  }, [loadReminderState, userId]);

  useEffect(() => {
    activeUserRef.current = userId;
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    void getBiometricSupport().then(setBioSupport).catch(() => {});
  }, [userId]);

  useEffect(() => {
    return () => {
      cancelAnimation(holdProgress);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (ready && !token) return <Redirect href="/onboarding" />;

  async function changeReminderHour(nextHour: number) {
    if (!user || reminderBusy) return;
    const clamped = ((nextHour % 24) + 24) % 24;
    setReminderHour(clamped);
    setReminderBusy(true);
    try {
      const preference = { enabled: remindersEnabled, hour: clamped };
      await saveReminderPreference(user.id, preference);
      if (remindersEnabled) {
        const commitments = summary?.pendingCommitments ?? [];
        const result = await syncReminders(user.id, commitments, preference);
        setReminderStatus(
          result.scheduledCount > 0
            ? `${result.scheduledCount} ${result.scheduledCount === 1 ? 'reminder' : 'reminders'} scheduled for ${clamped}:00.`
            : `Reminders on for ${clamped}:00 on each upcoming due date.`
        );
      }
    } catch {
      setReminderStatus('Could not update reminder time.');
    } finally {
      setReminderBusy(false);
    }
  }

  async function changeReminders(enabled: boolean) {
    if (!user || reminderBusy) return;
    const targetUserId = user.id;
    setReminderBusy(true);
    try {
      const existingPref = await getReminderPreference(targetUserId);
      const preference = { enabled, hour: existingPref.hour || 9 };

      if (enabled) {
        const granted = await requestReminderPermission();
        if (activeUserRef.current !== targetUserId) return;
        if (!granted) {
          setRemindersEnabled(false);
          setReminderPermissionDenied(true);
          setReminderStatus('Permission denied. Allow Cashflow notifications in Android settings.');
          return;
        }
        setReminderPermissionDenied(false);
        let commitments = summary?.pendingCommitments ?? [];
        if (token) {
          try {
            const fresh = await api.getCommitments(token);
            commitments = fresh.commitments;
          } catch {
            /* Fall back to cached pending commitments when offline. */
          }
        }
        if (activeUserRef.current !== targetUserId) return;
        const result = await syncReminders(targetUserId, commitments, preference);
        if (activeUserRef.current !== targetUserId) return;
        if (result.failedCount > 0 && result.scheduledCount === 0) {
          setRemindersEnabled(false);
          setReminderPermissionDenied(true);
          setReminderStatus('Could not schedule reminders. Check Android notification & alarm settings.');
          return;
        }
        await saveReminderPreference(targetUserId, preference);
        setRemindersEnabled(true);
        setReminderStatus(
          result.scheduledCount > 0
            ? `${result.scheduledCount} ${result.scheduledCount === 1 ? 'reminder' : 'reminders'} scheduled for ${preference.hour}:00.`
            : `Reminders on for ${preference.hour}:00 on each upcoming due date.`
        );
      } else {
        await clearReminders();
        if (activeUserRef.current !== targetUserId) return;
        await saveReminderPreference(targetUserId, preference);
        setRemindersEnabled(false);
        setReminderPermissionDenied(false);
        setReminderStatus('Reminders are off.');
      }
    } catch {
      if (activeUserRef.current === targetUserId) {
        setReminderStatus('Could not update reminders on this device.');
      }
    } finally {
      setReminderBusy(false);
    }
  }

  async function handleExport() {
    if (exporting || !token) return;
    setExporting(true);
    try {
      const data = await api.exportLedger(token);
      await Share.share({
        title: 'Cashflow Ledger Export (GHS)',
        message: JSON.stringify(data, null, 2),
      });
      showToast('Ledger export ready');
    } catch {
      showToast('Could not export ledger', 'error');
    } finally {
      setExporting(false);
    }
  }

  function handleDeleteAccount() {
    if (deleting || !token) return;
    cancelAnimation(holdProgress);
    holdProgress.set(0);
    setHoldingDelete(false);
    setDeleteReason('');
    setDeleteDetails('');
    setDeleteError(null);
    setDeleteOpen(true);
  }

  function startHoldDelete() {
    if (!deleteReason || deleting) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setHoldingDelete(true);
    setDeleteError(null);
    holdProgress.set(0);
    holdProgress.set(
      withTiming(
        1,
        { duration: HOLD_DELETE_MS, easing: Easing.linear },
        (finished) => {
          if (finished) {
            runOnJS(completeHoldDelete)();
          }
        }
      )
    );
  }

  function cancelHoldDelete() {
    if (deleting) return;
    setHoldingDelete(false);
    cancelAnimation(holdProgress);
    holdProgress.set(withTiming(0, { duration: 160, easing: Easing.out(Easing.quad) }));
  }

  function completeHoldDelete() {
    setHoldingDelete(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    void confirmDeleteAccount();
  }

  async function confirmDeleteAccount() {
    if (deleting || !token || !deleteReason) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteAccount(token, {
        reason: deleteReason,
        details: deleteDetails.trim() || undefined,
      });
      setDeleteOpen(false);
      await signOut();
    } catch {
      setDeleteError('Could not delete account right now. Check your connection and try again.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <TabFade style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}>
        <ScreenHeader title="Profile" subtitle="Account, preferences, and data" />

        <SurfaceCard style={styles.identityCard}>
          <View style={[styles.avatar, { backgroundColor: colors.strong }]}>
            <Text style={styles.avatarText}>{getInitials(user?.displayName)}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }} numberOfLines={1}>
              {user?.displayName || 'Cashflow member'}
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }} numberOfLines={1}>
              {user?.email || 'Private GHS ledger'}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: colors.incomeSoft }]}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.income }}>
              {summary?.accounts.length ?? 0} accts
            </Text>
          </View>
        </SurfaceCard>

        <View style={{ gap: 8 }}>
          <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>Preferences</Text>
          <SurfaceCard>
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.soft }]}>
                  <MaterialIcons name={THEME_META[themePreference].icon} size={18} color={colors.goldText} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Appearance</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    {themePreference === 'system'
                      ? `System (${themeMode === 'dark' ? 'Forest night' : 'Warm cream'})`
                      : themeMode === 'dark'
                        ? 'Forest night theme'
                        : 'Warm cream theme'}
                  </Text>
                </View>
              </View>
              <View ref={themeSwitchRef} collapsable={false}>
                <PressScale
                  onPress={() => {
                    const nextIdx = (THEME_CYCLE.indexOf(themePreference) + 1) % THEME_CYCLE.length;
                    const nextPref = THEME_CYCLE[nextIdx];
                    void Haptics.selectionAsync();
                    if (!reduced && themeSwitchRef.current?.measureInWindow) {
                      themeSwitchRef.current.measureInWindow((x, y, w, h) => {
                        setThemePreference(nextPref, { x: x + w / 2, y: y + h / 2 });
                      });
                    } else {
                      setThemePreference(nextPref);
                    }
                  }}
                  accessibilityLabel={`Theme: ${THEME_META[themePreference].label}`}
                  accessibilityHint="Double tap to switch between Auto, Light, and Dark appearance"
                  style={[
                    styles.themePill,
                    {
                      backgroundColor: colors.surface,
                      borderColor: themeMode === 'dark' ? '#2A5544' : colors.border,
                    },
                  ]}
                >
                  <MaterialIcons name={THEME_META[themePreference].icon} size={16} color={colors.goldText} />
                  <Text style={[styles.themePillText, { color: colors.ink }]}>
                    {THEME_META[themePreference].label}
                  </Text>
                </PressScale>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.goldSoft }]}>
                  <MaterialIcons name="notifications-none" size={18} color={colors.goldText} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Upcoming reminders</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>{reminderStatus}</Text>
                  {reminderPermissionDenied ? (
                    <PressScale
                      onPress={() => void Linking.openSettings()}
                      accessibilityLabel="Open Android notification settings"
                      style={{ alignSelf: 'flex-start', paddingVertical: 4 }}
                    >
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.income, textDecorationLine: 'underline' }}>
                        Open Android settings
                      </Text>
                    </PressScale>
                  ) : null}
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {reminderBusy ? <ActivityIndicator size="small" color={colors.income} /> : null}
                <Switch
                  accessibilityLabel="Upcoming reminders"
                  accessibilityHint="Toggle local reminders for upcoming bills and subscriptions"
                  accessibilityState={{ busy: reminderBusy, disabled: reminderBusy || !user }}
                  value={remindersEnabled}
                  disabled={reminderBusy || !user}
                  onValueChange={(enabled) => void changeReminders(enabled)}
                  trackColor={{ false: colors.border, true: colors.income }}
                  thumbColor="#FFFFFF"
                />
              </View>
            </View>
            {remindersEnabled ? (
              <>
                <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                <View style={styles.row}>
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconBox, { backgroundColor: colors.soft }]}>
                      <MaterialIcons name="schedule" size={18} color={colors.ink} />
                    </View>
                    <View>
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Reminder time</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                        Daily check-in hour
                      </Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <PressScale
                      disabled={reminderBusy}
                      onPress={() => void changeReminderHour(reminderHour - 1)}
                      accessibilityLabel="Earlier hour"
                      style={[styles.hourBtn, { backgroundColor: colors.soft, borderColor: colors.border }]}
                    >
                      <MaterialIcons name="remove" size={16} color={colors.ink} />
                    </PressScale>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.ink, minWidth: 54, textAlign: 'center', fontVariant: ['tabular-nums'] }}>
                      {String(reminderHour).padStart(2, '0')}:00
                    </Text>
                    <PressScale
                      disabled={reminderBusy}
                      onPress={() => void changeReminderHour(reminderHour + 1)}
                      accessibilityLabel="Later hour"
                      style={[styles.hourBtn, { backgroundColor: colors.soft, borderColor: colors.border }]}
                    >
                      <MaterialIcons name="add" size={16} color={colors.ink} />
                    </PressScale>
                  </View>
                </View>
              </>
            ) : null}
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <PressScale onPress={() => router.push('/categories' as never)} style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.goldSoft }]}>
                  <MaterialIcons name="label-outline" size={18} color={colors.goldText} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Manage categories</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    Add, archive, or remove labels
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
            </PressScale>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <PressScale
              onPress={() => {
                void Haptics.selectionAsync();
                startTour();
                router.replace('/');
              }}
              style={styles.row}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.incomeSoft }]}>
                  <MaterialIcons name="explore" size={18} color={colors.income} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Replay app tour</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    Walk through the main screens again
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
            </PressScale>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.infoSoft }]}>
                  <MaterialIcons name="payments" size={18} color={colors.info} />
                </View>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Currency</Text>
              </View>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.inkMuted }}>Ghanaian Cedi (GH₵)</Text>
            </View>
          </SurfaceCard>
        </View>

        <View style={{ gap: 8 }}>
          <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>Security</Text>
          <SurfaceCard>
            <PressScale
              onPress={() => setPinModalMode(hasPinLock ? 'change' : 'setup')}
              style={styles.row}
            >
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: hasPinLock ? colors.incomeSoft : colors.soft }]}>
                  <MaterialIcons name="pin" size={18} color={hasPinLock ? colors.income : colors.ink} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
                    {hasPinLock ? 'Change 4-digit PIN' : 'Set up 4-digit PIN'}
                  </Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    {hasPinLock ? 'App lock is active' : 'Lock Cashflow when opening the app'}
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
            </PressScale>
            {hasPinLock ? (
              <>
                <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                <View style={styles.row}>
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconBox, { backgroundColor: colors.goldSoft }]}>
                      <MaterialIcons name="fingerprint" size={18} color={colors.goldText} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
                        Unlock with {bioSupport.label}
                      </Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                        {!bioSupport.available
                          ? 'Requires a device with biometric hardware (available in APK build)'
                          : !bioSupport.enrolled
                            ? 'Add a fingerprint or face in Android Settings first'
                            : biometricsEnabled
                              ? `${bioSupport.label} enabled`
                              : `Use ${bioSupport.label.toLowerCase()} instead of typing your PIN`}
                      </Text>
                    </View>
                  </View>
                  <Switch
                    accessibilityLabel={`Unlock with ${bioSupport.label}`}
                    value={biometricsEnabled && bioSupport.available && bioSupport.enrolled}
                    disabled={bioBusy || !bioSupport.available || !bioSupport.enrolled}
                    onValueChange={async (enabled) => {
                      if (!user || bioBusy) return;
                      setBioBusy(true);
                      try {
                        if (enabled) {
                          const ok = await authenticateBiometric(`Enable ${bioSupport.label}`);
                          if (!ok) {
                            showToast('Biometric verification cancelled', 'info');
                            return;
                          }
                        }
                        await setBiometricsPreference(user.id, enabled);
                        await refreshLockState();
                        showToast(enabled ? `${bioSupport.label} enabled` : `${bioSupport.label} turned off`);
                      } finally {
                        setBioBusy(false);
                      }
                    }}
                    trackColor={{ false: colors.border, true: colors.income }}
                    thumbColor="#FFFFFF"
                  />
                </View>
                <View style={[styles.divider, { backgroundColor: colors.divider }]} />
                <PressScale onPress={() => setPinModalMode('disable')} style={styles.row}>
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconBox, { backgroundColor: colors.expenseSoft }]}>
                      <MaterialIcons name="lock-open" size={18} color={colors.expense} />
                    </View>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.expense }}>
                      Turn off PIN lock
                    </Text>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
                </PressScale>
              </>
            ) : null}
          </SurfaceCard>
        </View>

        <View style={{ gap: 8 }}>
          <Text style={[styles.sectionLabel, { color: colors.inkMuted }]}>Data &amp; privacy</Text>
          <SurfaceCard>
            <PressScale disabled={exporting} onPress={handleExport} style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.incomeSoft }]}>
                  <MaterialIcons name="upload-file" size={18} color={colors.income} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
                    {exporting ? 'Preparing export...' : 'Export ledger (JSON)'}
                  </Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    Accounts, transactions, and commitments
                  </Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
            </PressScale>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <PressScale onPress={handleDeleteAccount} style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.expenseSoft }]}>
                  <MaterialIcons name="delete-outline" size={18} color={colors.expense} />
                </View>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.expense }}>
                  Delete account &amp; data
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={colors.inkSubtle} />
            </PressScale>
          </SurfaceCard>
        </View>

        <SecondaryButton label="Sign out" icon="logout" onPress={() => void signOut()} />
      </ScrollView>
      </TabFade>
      <BottomNav active="profile" />

      {user && pinModalMode ? (
        <PinSetupModal
          key={pinModalMode}
          visible
          mode={pinModalMode}
          userId={user.id}
          biometricsEnabled={biometricsEnabled}
          colors={colors}
          onClose={() => setPinModalMode(null)}
          onSaved={() => {
            const savedMode = pinModalMode;
            setPinModalMode(null);
            void refreshLockState();
            showToast(
              savedMode === 'disable'
                ? 'PIN lock turned off'
                : savedMode === 'change'
                  ? 'PIN updated'
                  : '4-digit PIN set'
            );
          }}
        />
      ) : null}

      <Modal
        visible={deleteOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!deleting) setDeleteOpen(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalSheet, { backgroundColor: colors.canvas, borderColor: colors.border }]}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12 }}>
              <View style={{ gap: 4 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.ink }}>
                  Before you go
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.inkMuted }}>
                  Why are you deleting your account? This permanently removes your Cashflow ledger, accounts, and commitments.
                </Text>
              </View>

              <View style={{ gap: 8 }}>
                {DELETE_REASONS.map((reason) => {
                  const selected = deleteReason === reason;
                  return (
                    <PressScale
                      key={reason}
                      onPress={() => setDeleteReason(reason)}
                      style={[
                        styles.reasonRow,
                        {
                          backgroundColor: selected ? colors.expenseSoft : colors.surface,
                          borderColor: selected ? colors.expense : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.ink }}>
                        {reason}
                      </Text>
                      <MaterialIcons
                        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                        size={20}
                        color={selected ? colors.expense : colors.inkSubtle}
                      />
                    </PressScale>
                  );
                })}
              </View>

              <SurfaceCard style={styles.detailsBox}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>
                  Additional feedback (optional)
                </Text>
                <TextInput
                  value={deleteDetails}
                  onChangeText={setDeleteDetails}
                  maxLength={500}
                  multiline
                  placeholder="Tell us what could be better..."
                  placeholderTextColor={colors.inkSubtle}
                  style={[styles.detailsInput, { color: colors.ink }]}
                />
              </SurfaceCard>

              {deleteError ? (
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense }}>
                  {deleteError}
                </Text>
              ) : null}

              <View style={{ gap: 8, marginTop: 4 }}>
                <Pressable
                  onPressIn={startHoldDelete}
                  onPressOut={cancelHoldDelete}
                  disabled={!deleteReason || deleting}
                  accessibilityRole="button"
                  accessibilityLabel="Hold to delete account permanently"
                  accessibilityHint="Press and hold until the bar fills to permanently delete your account"
                  style={[
                    styles.holdBtn,
                    {
                      backgroundColor: !deleteReason ? colors.soft : '#3B1914',
                      borderColor: !deleteReason ? colors.border : colors.expense,
                      opacity: !deleteReason ? 0.6 : 1,
                    },
                  ]}
                >
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      styles.holdFill,
                      { backgroundColor: colors.expense },
                      holdFillStyle,
                    ]}
                  />
                  <View style={styles.holdContent}>
                    {deleting ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <MaterialIcons
                        name="delete-forever"
                        size={18}
                        color={!deleteReason ? colors.inkMuted : '#FFFFFF'}
                      />
                    )}
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: 15,
                        color: !deleteReason ? colors.inkMuted : '#FFFFFF',
                      }}
                    >
                      {!deleteReason
                        ? 'Select a reason above'
                        : deleting
                          ? 'Deleting account...'
                          : holdingDelete
                            ? 'Keep holding to delete...'
                            : 'Hold to delete permanently'}
                    </Text>
                  </View>
                </Pressable>
                <SecondaryButton
                  label="Keep my account"
                  disabled={deleting}
                  onPress={() => {
                    if (!deleting) setDeleteOpen(false);
                  }}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 112, gap: 18 },
  identityCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.displayBold, fontSize: 20, color: '#E3B963' },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, minHeight: 56, gap: 12 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1 },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  themePillText: { fontFamily: fonts.semiBold, fontSize: 13 },
  hourBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 43, 35, 0.55)', justifyContent: 'center', padding: 20 },
  modalSheet: { borderRadius: 22, borderWidth: 1, padding: 20, maxHeight: '88%' },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, minHeight: 48 },
  detailsBox: { padding: 12, gap: 4 },
  detailsInput: { fontFamily: fonts.regular, fontSize: 14, minHeight: 60, textAlignVertical: 'top', paddingVertical: 4 },
  holdBtn: { height: 52, borderRadius: 15, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  holdContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
});
