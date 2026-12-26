import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { PressScale, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import type { AccountItem, CommitmentItem } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

const MONEY_RE = /^\d+(\.\d{1,2})?$/;

export function CommitmentConfirmModal({
  commitment,
  accounts,
  busy,
  onConfirm,
  onClose,
}: {
  commitment: CommitmentItem | null;
  accounts: AccountItem[];
  busy: boolean;
  onConfirm: (commitmentId: string, accountId: string, actualPesewas: number) => void;
  onClose: () => void;
}) {
  const { colors } = useSession();
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [amountText, setAmountText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [lastId, setLastId] = useState<string | null>(null);
  if (commitment && commitment.id !== lastId) {
    setLastId(commitment.id);
    setSelectedAccountId(commitment.defaultAccountId ?? accounts[0]?.id ?? '');
    setAmountText(((commitment.amountPesewas + (commitment.kind === 'debt' ? commitment.interestPesewas : 0)) / 100).toFixed(2));
    setError(null);
  }

  if (!commitment) return null;

  const isIncome = commitment.kind === 'expected_income' || (commitment.kind === 'debt' && commitment.debtDirection === 'owed_to_me');
  const resolvedAccountId =
    accounts.some((a) => a.id === selectedAccountId)
      ? selectedAccountId
      : (commitment.defaultAccountId && accounts.some((a) => a.id === commitment.defaultAccountId)
          ? commitment.defaultAccountId
          : accounts[0]?.id ?? '');

  function handleConfirm() {
    if (!commitment || busy) return;
    setError(null);
    const normalized = amountText.replace(/,/g, '').trim();
    if (!MONEY_RE.test(normalized)) {
      setError('Enter a valid amount greater than zero.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    const pesewas = Math.round(Number(normalized) * 100);
    if (!Number.isSafeInteger(pesewas) || pesewas <= 0) {
      setError('Enter a valid amount greater than zero.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (!resolvedAccountId) {
      setError('Select an account first.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (!isIncome) {
      const selectedAccount = accounts.find((a) => a.id === resolvedAccountId);
      if (selectedAccount && pesewas > selectedAccount.balancePesewas) {
        setError(`Insufficient balance in ${selectedAccount.name} (${formatGHS(selectedAccount.balancePesewas)} available).`);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        return;
      }
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onConfirm(commitment.id, resolvedAccountId, pesewas);
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }}>
      <View style={styles.backdrop}>
        <SurfaceCard style={styles.card}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>
                  {isIncome ? 'Confirm income received' : 'Confirm payment'}
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
                  {commitment.title} · Due {commitment.dueDate.slice(0, 10)}
                </Text>
              </View>
              <PressScale
                disabled={busy}
                onPress={onClose}
                accessibilityLabel="Close"
                style={[styles.closeBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="close" size={18} color={colors.ink} />
              </PressScale>
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[styles.label, { color: colors.inkMuted }]}>
                {isIncome ? 'Deposit into account' : 'Deduct from account'}
              </Text>
              <View style={styles.chipWrap}>
                {accounts.map((acc) => {
                  const active = acc.id === resolvedAccountId;
                  return (
                    <PressScale
                      key={acc.id}
                      disabled={busy}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setError(null);
                        setSelectedAccountId(acc.id);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.strong : colors.surface,
                          borderColor: active ? colors.strong : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>
                        {acc.name}
                      </Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 11, color: active ? '#C4D6CA' : colors.inkMuted }}>
                        {formatGHS(acc.balancePesewas)}
                      </Text>
                    </PressScale>
                  );
                })}
              </View>
            </View>

            <View style={[styles.amountBox, { backgroundColor: colors.soft, borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.inkMuted }]}>Actual amount (GH₵)</Text>
              {commitment.kind === 'debt' && (
                <Text style={{ color: colors.inkMuted, fontFamily: fonts.regular, fontSize: 12 }}>
                  Remaining principal {formatGHS(commitment.amountPesewas)} · Interest {formatGHS(commitment.interestPesewas)}. Enter a partial or full payment. Interest is paid first.
                </Text>
              )}
              <TextInput
                value={amountText}
                onChangeText={(t) => {
                  setError(null);
                  setAmountText(t);
                }}
                editable={!busy}
                keyboardType="decimal-pad"
                style={[styles.amountInput, { color: colors.ink }]}
              />
            </View>

            {error ? (
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense }}>{error}</Text>
            ) : null}

            <View style={{ gap: 8, marginTop: 4 }}>
              <PrimaryButton
                label={isIncome ? 'Mark received' : 'Confirm & deduct'}
                icon="check"
                loading={busy}
                disabled={!resolvedAccountId}
                onPress={handleConfirm}
              />
              <SecondaryButton label="Cancel" disabled={busy} onPress={onClose} />
            </View>
          </ScrollView>
        </SurfaceCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 20, 15, 0.62)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    padding: 20,
    maxHeight: '86%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    width: '100%',
  },
  chip: {
    flexGrow: 1,
    minWidth: '28%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amountBox: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  amountInput: {
    fontFamily: fonts.bold,
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
});
