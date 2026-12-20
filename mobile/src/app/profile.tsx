import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import Animated, { cancelAnimation, Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, PressScale, ScreenHeader, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { clearReminders, getReminderPermission, getReminderPreference, requestReminderPermission, saveReminderPreference, syncReminders } from '@/data/reminders';
import { fonts } from '@/theme/tokens';

const HOLD_DELETE_MS = 1800;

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
  const { ready, token, user, summary, colors, themeMode, toggleTheme, signOut } = useSession();
  const [exporting, setExporting] = useState(false);
  const [remindersEnabled, setRemindersEnabled] = useState(false);
  const [reminderBusy, setReminderBusy] = useState(false);
  const [reminderStatus, setReminderStatus] = useState('Remind me at 9:00 on the due date');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState<string>('');
  const [deleteDetails, setDeleteDetails] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [holdingDelete, setHoldingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const holdProgress = useSharedValue(0);

  const holdFillStyle = useAnimatedStyle(() => ({
    width: `${holdProgress.value * 100}%`,
  }));
  const userId = user?.id;

  useEffect(() => {
    if (!userId) return;
    void Promise.all([getReminderPreference(userId), getReminderPermission()]).then(([preference, granted]) => {
      setRemindersEnabled(preference.enabled && granted);
      if (preference.enabled && !granted) setReminderStatus('Phone permission is off. Enable reminders again to request it.');
    }).catch(() => setReminderStatus('Could not read reminder settings.'));
  }, [userId]);

  if (ready && !token) return <Redirect href="/onboarding" />;

  async function changeReminders(enabled: boolean) {
    if (!user || !token || reminderBusy) return;
    setReminderBusy(true);
    try {
      if (enabled && !await requestReminderPermission()) {
        setReminderStatus('Permission denied. Allow Cashflow notifications in Android settings.');
        return;
      }
      const preference = { enabled, hour: 9 };
      if (enabled) {
        const fresh = await api.getCommitments(token);
        await syncReminders(user.id, fresh.commitments, preference);
      } else {
        await clearReminders();
      }
      await saveReminderPreference(user.id, preference);
      setRemindersEnabled(enabled);
      setReminderStatus(enabled ? 'Reminders set for 9:00 on each upcoming due date.' : 'Reminders are off.');
    } catch {
      setReminderStatus('Could not update reminders. Try again when connected.');
    } finally {
      setReminderBusy(false);
    }
  }

  async function handleExport() {
    if (!token) return;
    setExporting(true);
    try {
      const data = await api.exportLedger(token);
      await Share.share({
        title: 'Cashflow Ledger Export (GHS)',
        message: JSON.stringify(data, null, 2),
      });
    } finally {
      setExporting(false);
    }
  }

  function handleDeleteAccount() {
    if (!token) return;
    cancelAnimation(holdProgress);
    holdProgress.value = 0;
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
    holdProgress.value = 0;
    holdProgress.value = withTiming(
      1,
      { duration: HOLD_DELETE_MS, easing: Easing.linear },
      (finished) => {
        if (finished) {
          runOnJS(completeHoldDelete)();
        }
      }
    );
  }

  function cancelHoldDelete() {
    if (deleting) return;
    setHoldingDelete(false);
    cancelAnimation(holdProgress);
    holdProgress.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.quad) });
  }

  function completeHoldDelete() {
    setHoldingDelete(false);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    void confirmDeleteAccount();
  }

  async function confirmDeleteAccount() {
    if (!token || !deleteReason) return;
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
                  <MaterialIcons name={themeMode === 'dark' ? 'dark-mode' : 'light-mode'} size={18} color={colors.ink} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Dark appearance</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                    {themeMode === 'dark' ? 'Forest night theme' : 'Warm cream theme'}
                  </Text>
                </View>
              </View>
              <Switch
                value={themeMode === 'dark'}
                onValueChange={toggleTheme}
                trackColor={{ false: colors.border, true: colors.income }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View style={[styles.divider, { backgroundColor: colors.divider }]} />
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <View style={[styles.iconBox, { backgroundColor: colors.goldSoft }]}>
                  <MaterialIcons name="notifications-none" size={18} color={colors.goldText} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>Upcoming reminders</Text>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>{reminderStatus}</Text>
                </View>
              </View>
              <Switch
                accessibilityLabel="Upcoming reminders"
                value={remindersEnabled}
                disabled={reminderBusy || !user}
                onValueChange={(enabled) => void changeReminders(enabled)}
                trackColor={{ false: colors.border, true: colors.income }}
                thumbColor="#FFFFFF"
              />
            </View>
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
      <BottomNav active="profile" />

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
                  Why are you deleting your account? This permanently removes your Neon ledger, accounts, and commitments.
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
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 18 },
  identityCard: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontFamily: fonts.displayBold, fontSize: 20, color: '#E3B963' },
  badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  sectionLabel: { fontFamily: fonts.bold, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, minHeight: 56, gap: 12 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  iconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 43, 35, 0.55)', justifyContent: 'center', padding: 20 },
  modalSheet: { borderRadius: 22, borderWidth: 1, padding: 20, maxHeight: '88%' },
  reasonRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12, borderWidth: 1.5, minHeight: 48 },
  detailsBox: { padding: 12, gap: 4 },
  detailsInput: { fontFamily: fonts.regular, fontSize: 14, minHeight: 60, textAlignVertical: 'top', paddingVertical: 4 },
  holdBtn: { height: 52, borderRadius: 15, borderWidth: 1, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' },
  holdFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  holdContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 16 },
});
