import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { type AccountItem, type CommitmentItem } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';
import { PressScale, PrimaryButton, SecondaryButton } from './CraftedPrimitives';

export function SubscriptionPromptModal({
  commitment,
  accounts,
  busyAction,
  onClose,
  onPaid,
  onAskLater,
  onNotPaid,
}: {
  commitment: CommitmentItem | null;
  accounts: AccountItem[];
  busyAction: 'paid' | 'later' | 'unpaid' | null;
  onClose: () => void;
  onPaid: (commitmentId: string, accountId: string) => Promise<void>;
  onAskLater: (commitmentId: string) => Promise<void>;
  onNotPaid: (commitmentId: string) => Promise<void>;
}) {
  const { colors } = useSession();
  const [pickedAccount, setPickedAccount] = useState<{ commitmentId: string; accountId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastCommitmentId, setLastCommitmentId] = useState<string | null>(null);

  if (commitment && commitment.id !== lastCommitmentId) {
    setLastCommitmentId(commitment.id);
    setError(null);
  }

  if (!commitment) return null;

  const preferred =
    commitment.defaultAccountId && accounts.some((a) => a.id === commitment.defaultAccountId)
      ? commitment.defaultAccountId
      : (accounts[0]?.id ?? null);
  const selectedAccountId =
    (pickedAccount?.commitmentId === commitment.id && accounts.some((a) => a.id === pickedAccount.accountId)
      ? pickedAccount.accountId
      : null) ?? preferred;

  const dueDate = (commitment.dueDate || '').slice(0, 10);
  const isBusy = busyAction !== null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!isBusy) onClose(); }}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (!isBusy) onClose(); }} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.sheetContent}
          >
            <View style={styles.topRow}>
              <View style={[styles.iconBadge, { backgroundColor: colors.infoSoft }]}>
                <MaterialIcons name="repeat" size={22} color={colors.info} />
              </View>
              <PressScale
                disabled={isBusy}
                onPress={onClose}
                accessibilityLabel="Close prompt"
                style={[styles.closeBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="close" size={18} color={colors.inkMuted} />
              </PressScale>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.title, { color: colors.ink }]}>Has {commitment.title} been paid?</Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                Due {dueDate} · Monthly subscription. Cashflow will only deduct money if you confirm.
              </Text>
            </View>

            <View style={[styles.amountCard, { backgroundColor: colors.soft, borderColor: colors.border }]}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Subscription amount</Text>
              <Text style={[styles.amountText, { color: colors.ink }]}>{formatGHS(commitment.amountPesewas)}</Text>
            </View>

            {accounts.length > 0 ? (
              <View style={{ gap: 8 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Deduct from account</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' }}>
                  {accounts.map((acc) => {
                    const active = selectedAccountId === acc.id;
                    return (
                      <PressScale
                        key={acc.id}
                        disabled={isBusy}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setError(null);
                          setPickedAccount({ commitmentId: commitment.id, accountId: acc.id });
                        }}
                        style={[
                          styles.accountChip,
                          {
                            backgroundColor: active ? colors.strong : colors.soft,
                            borderColor: active ? colors.strong : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                          {acc.name} · {formatGHS(acc.balancePesewas)}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {error ? (
              <View style={[styles.errBox, { backgroundColor: colors.expenseSoft }]}>
                <MaterialIcons name="error-outline" size={18} color={colors.expense} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
              </View>
            ) : null}

            <View style={{ gap: 10, marginTop: 4 }}>
              <PrimaryButton
                label="It has been paid"
                icon="check"
                loading={busyAction === 'paid'}
                disabled={isBusy || !selectedAccountId}
                onPress={() => {
                  if (!selectedAccountId) return;
                  const selectedAccount = accounts.find((a) => a.id === selectedAccountId);
                  if (selectedAccount && commitment.amountPesewas > selectedAccount.balancePesewas) {
                    setError(
                      `Insufficient balance in ${selectedAccount.name} (${formatGHS(selectedAccount.balancePesewas)} available).`
                    );
                    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                    return;
                  }
                  setError(null);
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  void onPaid(commitment.id, selectedAccountId);
                }}
              />

              <SecondaryButton
                label={busyAction === 'later' ? 'Snoozing...' : 'Ask me later'}
                icon="schedule"
                disabled={isBusy}
                onPress={() => {
                  if (!isBusy) void onAskLater(commitment.id);
                }}
              />

              <PressScale
                disabled={isBusy}
                onPress={() => void onNotPaid(commitment.id)}
                accessibilityRole="button"
                accessibilityLabel="It has not been paid"
                style={[
                  styles.unpaidBtn,
                  {
                    backgroundColor: colors.expenseSoft,
                    borderColor: 'rgba(158, 58, 38, 0.25)',
                    opacity: isBusy && busyAction !== 'unpaid' ? 0.6 : 1,
                  },
                ]}
              >
                {busyAction === 'unpaid' ? (
                  <ActivityIndicator size="small" color={colors.expense} />
                ) : (
                  <>
                    <MaterialIcons name="close" size={18} color={colors.expense} />
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.expense }}>
                      It has not been paid
                    </Text>
                  </>
                )}
              </PressScale>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 26, 20, 0.54)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  sheet: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    maxHeight: '88%',
  },
  sheetContent: {
    gap: 16,
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBadge: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  closeBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 22, letterSpacing: -0.4 },
  subtitle: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  amountCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  amountText: { fontFamily: fonts.bold, fontSize: 26, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  accountChip: { flexGrow: 1, minWidth: '28%', height: 36, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  errBox: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12 },
  unpaidBtn: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
