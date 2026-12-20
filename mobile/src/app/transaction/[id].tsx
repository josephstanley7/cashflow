import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError, type LedgerTransaction } from '@/data/api';
import { getCategories } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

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

  useEffect(() => {
    if (!token || !id) return;
    void api
      .getTransaction(token, id)
      .then((res) => {
        const t = res.transaction;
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
  }, [token, id]);

  async function handleSave() {
    if (!token || !tx) return;
    setError(null);
    const parsed = Number.parseFloat(amountText.replace(/,/g, ''));
    const pesewas = Math.round(parsed * 100);
    if (!Number.isFinite(parsed) || pesewas <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!accountId) {
      setError('Select an account.');
      return;
    }
    if (tx.kind === 'transfer' && (!destinationId || destinationId === accountId)) {
      setError('Choose a different destination account.');
      return;
    }

    setSaving(true);
    try {
      await api.updateTransaction(token, tx.id, {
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
    } finally {
      setSaving(false);
    }
  }

  function handleDelete() {
    if (!token || !tx) return;
    Alert.alert('Delete transaction?', 'This removes the transaction and updates your account balance.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setSaving(true);
          try {
            await api.deleteTransaction(token, tx.id);
            await refresh();
            router.back();
          } catch (e) {
            setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not delete transaction');
            setSaving(false);
          }
        },
      },
    ]);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader title="Edit transaction" subtitle={tx ? `${tx.kind} · ${tx.financialDate.slice(0, 10)}` : ''} />

        {loading ? (
          <ActivityIndicator size="large" color={colors.strong} style={{ marginTop: 32 }} />
        ) : tx ? (
          <>
            <SurfaceCard style={{ padding: 18, gap: 6, borderColor: colors.strong, borderWidth: 1.5 }}>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.inkMuted }}>Amount (GH₵)</Text>
              <TextInput
                value={amountText}
                onChangeText={setAmountText}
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
                    onPress={() => setAccountId(acc.id)}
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
                          onPress={() => setDestinationId(acc.id)}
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
                        onPress={() => setCategory(cat)}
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

            <SurfaceCard>
              <CalendarDateField label="Date" value={financialDate} onChange={setFinancialDate} />
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <View style={{ padding: 16, gap: 4 }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Note</Text>
                <TextInput
                  value={note}
                  onChangeText={setNote}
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

            <View style={{ gap: 10, marginTop: 8 }}>
              <PrimaryButton label="Save changes" icon="check" loading={saving} onPress={handleSave} />
              <SecondaryButton label="Delete transaction" icon="delete-outline" onPress={handleDelete} />
            </View>
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, gap: 14 },
  label: { fontFamily: fonts.semiBold, fontSize: 12, marginTop: 4 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
});
