import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ModalHeader, PressScale, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError, type LedgerTransaction } from '@/data/api';
import { getCategories } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

function parseMoneyPesewas(raw: string): number | null {
  const normalized = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(pesewas) ? pesewas : null;
}

export default function TransactionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, summary, colors, refresh } = useSession();

  const accounts = summary?.accounts ?? [];
  const [tx, setTx] = useState<LedgerTransaction | null>(null);
  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState('');
  const [destinationId, setDestinationId] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [financialDate, setFinancialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'delete' | 'reverse' | null>(null);

  const fetchTransaction = useCallback(
    (txId: string) => {
      if (!token) return;
      void api
        .getTransaction(token, txId)
        .then((res) => {
          const t = res.transaction;
          setError(null);
          setTx(t);
          setAmountText((t.amountPesewas / 100).toFixed(2));
          setCategory(t.category || '');
          setFinancialDate(t.financialDate.slice(0, 10));
          setNote(t.note || '');
          if (t.kind === 'transfer' && t.effects.length === 2) {
            const fromEff = t.effects.find((e) => e.signedPesewas < 0);
            const toEff = t.effects.find((e) => e.signedPesewas > 0);
            setAccountId(fromEff?.accountId || '');
            setDestinationId(toEff?.accountId || '');
          } else {
            setAccountId(t.effects[0]?.accountId || '');
          }
          if (t.kind === 'expense' || t.kind === 'income') {
            void getCategories(t.kind).then((list) => {
              setCategories(list.filter((c) => !c.archived).map((c) => c.name));
            });
          }
        })
        .catch(() => setError('Could not load transaction'))
        .finally(() => setLoading(false));
    },
    [token]
  );

  useEffect(() => {
    if (!id) return;
    fetchTransaction(id);
  }, [id, fetchTransaction]);

  const isReadOnly = Boolean(
    tx && (tx.reversed || tx.kind === 'adjustment' || tx.kind === 'reversal' || tx.source === 'commitment')
  );

  async function handleSave() {
    if (saving || !token || !tx || isReadOnly) return;
    setError(null);
    const pesewas = parseMoneyPesewas(amountText);
    if (pesewas === null || pesewas <= 0) {
      setError('Enter a valid amount greater than zero (e.g. 25.00).');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (!accountId) {
      setError('Select an account.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (tx.kind === 'transfer' && (!destinationId || destinationId === accountId)) {
      setError('Choose a different destination account.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (tx.kind === 'expense' || tx.kind === 'transfer') {
      const sourceAccount = accounts.find((a) => a.id === accountId);
      if (sourceAccount) {
        const origEffect = tx.effects.find((e) => e.accountId === accountId && e.signedPesewas < 0);
        const effectiveAvailable =
          sourceAccount.balancePesewas + (origEffect ? Math.abs(origEffect.signedPesewas) : 0);
        if (pesewas > effectiveAvailable) {
          setError(`Insufficient balance in ${sourceAccount.name} (${formatGHS(effectiveAvailable)} available).`);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          return;
        }
      }
    }

    setSaving(true);
    try {
      await api.updateTransaction(token, tx.id, {
        requestId: newRequestId(),
        amountPesewas: pesewas,
        accountId,
        destinationId: tx.kind === 'transfer' ? destinationId : null,
        category: tx.kind === 'transfer' ? 'Transfer' : category.trim() || null,
        note: note.trim() || null,
        financialDate,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refresh();
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not update transaction');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (saving || !token || !tx || isReadOnly) return;
    setDialog('delete');
  }

  async function runDelete() {
    if (saving || !token || !tx) return;
    setSaving(true);
    try {
      await api.deleteTransaction(token, tx.id);
      setDialog(null);
      await refresh();
      router.back();
    } catch (e) {
      setDialog(null);
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not delete transaction');
      setSaving(false);
    }
  }

  function handleReverse() {
    if (saving || !token || !tx || tx.kind === 'reversal') return;
    setDialog('reverse');
  }

  async function runReverse() {
    if (saving || !token || !tx) return;
    const isCommitment = tx.source === 'commitment';
    setSaving(true);
    setError(null);
    try {
      await api.reverseTransaction(token, tx.id, {
        requestId: newRequestId(),
        reopenCommitment: isCommitment,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDialog(null);
      await refresh();
      router.back();
    } catch (e) {
      setDialog(null);
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not reverse transaction');
      setSaving(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader title={isReadOnly ? 'Transaction details' : 'Edit transaction'} subtitle={tx ? `${tx.kind} · ${tx.financialDate.slice(0, 10)}` : ''} />

        {loading ? (
          <ActivityIndicator size="large" color={colors.strong} style={{ marginTop: 32 }} />
        ) : tx ? (
          <>
            {isReadOnly ? (
              <View style={[styles.errBox, { backgroundColor: colors.infoSoft }]}>
                <MaterialIcons name="lock-outline" size={18} color={colors.info} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.info, flex: 1 }}>
                  {tx.source === 'commitment'
                    ? 'This payment was posted from a scheduled item. If it was a mistake, reverse it below. The money goes back to the account and the item reopens.'
                    : `This ${tx.kind} entry is part of your auditable ledger trail and cannot be edited or deleted.`}
                </Text>
              </View>
            ) : null}

            <SurfaceCard style={{ width: '100%', padding: 18, gap: 6, borderColor: colors.strong, borderWidth: 1.5 }}>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.inkMuted }}>Amount (GH₵)</Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
                editable={!isReadOnly}
                keyboardType="decimal-pad"
                style={{ fontFamily: fonts.bold, fontSize: 34, color: colors.ink, fontVariant: ['tabular-nums'] }}
              />
            </SurfaceCard>

            <Text style={[styles.label, { color: colors.inkMuted }]}>{tx.kind === 'transfer' ? 'From account' : 'Account'}</Text>
            <View style={styles.chipWrap}>
              {accounts.map((acc) => {
                const active = accountId === acc.id;
                return (
                  <PressScale
                    key={acc.id}
                    disabled={isReadOnly}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setError(null);
                      setAccountId(acc.id);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? colors.strong : colors.surface,
                        borderColor: active ? colors.strong : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>{acc.name}</Text>
                  </PressScale>
                );
              })}
            </View>

            {tx.kind === 'transfer' ? (
              <>
                <Text style={[styles.label, { color: colors.inkMuted }]}>To account</Text>
                <View style={styles.chipWrap}>
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => {
                      const active = destinationId === acc.id;
                      return (
                        <PressScale
                          key={acc.id}
                          disabled={isReadOnly}
                          onPress={() => {
                            void Haptics.selectionAsync();
                            setError(null);
                            setDestinationId(acc.id);
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? colors.info : colors.surface,
                              borderColor: active ? colors.info : colors.border,
                            },
                          ]}
                        >
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>{acc.name}</Text>
                        </PressScale>
                      );
                    })}
                </View>
              </>
            ) : (
              <>
                <Text style={[styles.label, { color: colors.inkMuted }]}>Category</Text>
                <View style={styles.chipWrap}>
                  {categories.map((cat) => {
                    const active = category === cat;
                    return (
                      <PressScale
                        key={cat}
                        disabled={isReadOnly}
                        onPress={() => {
                          void Haptics.selectionAsync();
                          setError(null);
                          setCategory(cat);
                        }}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? colors.strong : colors.surface,
                            borderColor: active ? colors.strong : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>{cat}</Text>
                      </PressScale>
                    );
                  })}
                </View>
              </>
            )}

            <SurfaceCard style={{ width: '100%' }}>
              <CalendarDateField
                label="Date"
                value={financialDate}
                onChange={(d) => {
                  if (!isReadOnly) setFinancialDate(d);
                }}
              />
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <View style={{ padding: 16, gap: 4 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Note</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
                  editable={!isReadOnly}
                  placeholder="Optional note"
                  placeholderTextColor={colors.inkSubtle}
                  style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.ink }}
                />
              </View>
            </SurfaceCard>

            {error ? (
              <View style={[styles.errBox, { backgroundColor: colors.expenseSoft }]}>
                <MaterialIcons name="error-outline" size={18} color={colors.expense} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
              </View>
            ) : null}

            {!isReadOnly ? (
              <View style={{ width: '100%', gap: 10, marginTop: 8 }}>
                <PrimaryButton label="Save changes" icon="check" loading={saving} onPress={handleSave} />
                <SecondaryButton label="Remove from balance" icon="delete-outline" disabled={saving} onPress={handleDelete} />
              </View>
            ) : tx.kind !== 'reversal' ? (
              <View style={{ width: '100%', gap: 10, marginTop: 8 }}>
                <SecondaryButton
                  label={tx.source === 'commitment' ? 'Reverse & reopen commitment' : 'Post reversal entry'}
                  icon="undo"
                  disabled={saving}
                  onPress={handleReverse}
                />
              </View>
            ) : null}
          </>
        ) : (
          <SurfaceCard style={{ padding: 20, gap: 12, marginTop: 16 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }}>
              {error || 'Transaction not found'}
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
              Could not load this transaction. Check your connection and try again.
            </Text>
            <SecondaryButton
              label="Retry"
              icon="refresh"
              onPress={() => {
                if (!id) return;
                setLoading(true);
                setError(null);
                fetchTransaction(id);
              }}
            />
          </SurfaceCard>
        )}
      </ScrollView>
      <ConfirmDialog
        visible={dialog !== null}
        busy={saving}
        icon={dialog === 'reverse' ? 'undo' : 'delete-outline'}
        title={
          dialog === 'reverse'
            ? tx?.source === 'commitment' ? 'Reverse this payment?' : 'Reverse transaction?'
            : 'Remove from balance?'
        }
        message={
          dialog === 'reverse'
            ? tx?.source === 'commitment'
              ? 'The money goes back to the account and the scheduled item reopens so you can confirm it again. Your history stays intact.'
              : 'This posts an opposite entry that restores your balance. Your history stays intact.'
            : 'This posts a reversal and keeps the original transaction in your history.'
        }
        confirmLabel={dialog === 'reverse' ? (tx?.source === 'commitment' ? 'Reverse and reopen' : 'Post reversal') : 'Reverse'}
        destructive={dialog !== 'reverse'}
        onConfirm={() => void (dialog === 'reverse' ? runReverse() : runDelete())}
        onCancel={() => setDialog(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, gap: 14 },
  label: { fontFamily: fonts.semiBold, fontSize: 12, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  chip: { flexGrow: 1, minWidth: '28%', height: 38, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  errBox: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
});
