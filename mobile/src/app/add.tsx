import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { getCategories } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type TxKind = 'expense' | 'income' | 'transfer';

const DEFAULT_EXPENSE_CATEGORIES = [
  'Food & groceries',
  'Transport',
  'Utilities & internet',
  'Airtime & data',
  'Rent & housing',
  'Health',
  'Shopping',
];

const DEFAULT_INCOME_CATEGORIES = [
  'Salary',
  'Business',
  'Gift',
  'Freelance',
  'Refund',
  'Allowance',
];

export default function AddTransactionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind?: string }>();
  const { token, summary, colors, refresh } = useSession();

  const accounts = summary?.accounts ?? [];
  const kind: TxKind =
    params.kind === 'income' || params.kind === 'transfer' ? params.kind : 'expense';

  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [destinationId, setDestinationId] = useState(accounts[1]?.id ?? '');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [financialDate, setFinancialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savedAmount, setSavedAmount] = useState<number | null>(null);
  const [requestId] = useState(() => newRequestId());

  useEffect(() => {
    if (kind === 'transfer') return;
    void getCategories(kind).then((list) => {
      const active = list.filter((c) => !c.archived).map((c) => c.name);
      setCategories(active);
      setCategory((prev) => (prev && active.includes(prev) ? prev : active[0] ?? ''));
    });
  }, [kind]);

  const activeAccount = useMemo(() => accounts.find((a) => a.id === accountId) ?? accounts[0], [accounts, accountId]);

  const accentColor = kind === 'expense' ? colors.expense : kind === 'income' ? colors.income : colors.info;
  const accentSoft = kind === 'expense' ? colors.expenseSoft : kind === 'income' ? colors.incomeSoft : colors.infoSoft;

  async function handleSubmit() {
    if (!token) return;
    setError(null);
    const parsed = Number.parseFloat(amountText.replace(/,/g, ''));
    const pesewas = Math.round(parsed * 100);
    if (!Number.isFinite(parsed) || pesewas <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }
    if (!activeAccount) {
      setError('Create an account first.');
      return;
    }
    if (kind === 'transfer') {
      if (!destinationId || destinationId === activeAccount.id) {
        setError('Choose a different destination account for a transfer.');
        return;
      }
      if (pesewas > activeAccount.balancePesewas) {
        setError(`Insufficient balance in ${activeAccount.name} (${formatGHS(activeAccount.balancePesewas)} available).`);
        return;
      }
    }

    setLoading(true);
    try {
      await api.postTransaction(token, {
        requestId,
        kind,
        amountPesewas: pesewas,
        accountId: activeAccount.id,
        destinationId: kind === 'transfer' ? destinationId : null,
        category: kind === 'transfer' ? 'Transfer' : category.trim() || null,
        note: note.trim() || null,
        financialDate,
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refresh();
      setSavedAmount(pesewas);
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not save transaction');
    } finally {
      setLoading(false);
    }
  }

  if (savedAmount !== null) {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <ModalHeader title="Transaction recorded" subtitle="Ledger updated" closeIcon="close" />
        <SurfaceCard style={{ padding: 24, gap: 12, marginTop: 20 }}>
          <View style={[styles.checkCircle, { backgroundColor: colors.incomeSoft }]}>
            <MaterialIcons name="check" size={28} color={colors.income} />
          </View>
          <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.ink }}>{note || category || kind}</Text>
          <Text
            style={{
              fontFamily: fonts.bold,
              fontSize: 34,
              letterSpacing: -0.9,
              color: accentColor,
              fontVariant: ['tabular-nums'],
            }}
          >
            {kind === 'expense' ? formatGHS(-savedAmount) : formatGHS(savedAmount, { signed: kind === 'income' })}
          </Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
            {kind === 'expense' ? 'Deducted from' : kind === 'income' ? 'Added to' : 'Transferred from'} {activeAccount?.name}
          </Text>
        </SurfaceCard>
        <View style={{ flex: 1 }} />
        <PrimaryButton label="Done" onPress={() => router.back()} />
      </View>
    );
  }

  const modalTitle =
    kind === 'expense' ? 'Add expense' : kind === 'income' ? 'Record income' : 'Transfer money';

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.root, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader title={modalTitle} closeIcon="close" />

        <SurfaceCard style={{ padding: 20, gap: 8, marginTop: 14, borderColor: accentColor, borderWidth: 1.5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: accentColor }}>
              {kind === 'expense' ? 'Amount spent' : kind === 'income' ? 'Amount received' : 'Amount to transfer'}
            </Text>
            <View style={[styles.signBadge, { backgroundColor: accentSoft }]}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: accentColor }}>
                {kind === 'expense' ? 'Deducted' : kind === 'income' ? 'Added' : 'Moved'}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: accentColor }}>
              {kind === 'expense' ? '-GH₵' : kind === 'income' ? '+GH₵' : 'GH₵'}
            </Text>
            <TextInput
              value={amountText}
              onChangeText={setAmountText}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.inkSubtle}
              autoFocus
              style={{ flex: 1, fontFamily: fonts.bold, fontSize: 38, color: colors.ink, fontVariant: ['tabular-nums'] }}
            />
          </View>
        </SurfaceCard>

        <Text style={[styles.label, { color: colors.inkMuted }]}>
          {kind === 'expense' ? 'Paid from' : kind === 'income' ? 'Deposited to' : 'From account'}
        </Text>
        <View style={styles.chipWrap}>
          {accounts.map((acc) => {
            const active = (activeAccount?.id ?? '') === acc.id;
            return (
              <PressScale
                key={acc.id}
                onPress={() => setAccountId(acc.id)}
                style={[
                  styles.accChip,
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
        {activeAccount ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted, marginTop: 6 }}>
            Available in {activeAccount.name}: {formatGHS(activeAccount.balancePesewas)}
          </Text>
        ) : null}

        {kind === 'transfer' ? (
          <>
            <Text style={[styles.label, { color: colors.inkMuted }]}>To account</Text>
            <View style={styles.chipWrap}>
              {accounts
                .filter((a) => a.id !== activeAccount?.id)
                .map((acc) => {
                  const active = destinationId === acc.id;
                  return (
                    <PressScale
                      key={acc.id}
                      onPress={() => setDestinationId(acc.id)}
                      style={[
                        styles.accChip,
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
            {(() => {
              const destAcc = accounts.find((a) => a.id === destinationId);
              return destAcc ? (
                <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted, marginTop: 6 }}>
                  Current balance in {destAcc.name}: {formatGHS(destAcc.balancePesewas)}
                </Text>
              ) : null;
            })()}
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 8 }}>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.inkMuted }}>
                {kind === 'expense' ? 'What was this for?' : 'Where is this income from?'}
              </Text>
              <PressScale onPress={() => router.push('/categories' as never)}>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.goldText }}>Manage</Text>
              </PressScale>
            </View>
            <View style={styles.chipWrap}>
              {categories.map((cat) => {
                const active = category === cat;
                return (
                  <PressScale
                    key={cat}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.accChip,
                      {
                        backgroundColor: active ? accentColor : colors.surface,
                        borderColor: active ? accentColor : colors.border,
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

        <SurfaceCard style={{ marginTop: 14 }}>
          <CalendarDateField label="Date" value={financialDate} onChange={setFinancialDate} />
          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <View style={{ padding: 16, gap: 4 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Note (optional)</Text>
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={kind === 'expense' ? 'e.g. Lunch at work' : kind === 'income' ? 'e.g. December salary' : 'e.g. MoMo to Cash'}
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

        <View style={{ marginTop: 22 }}>
          <PrimaryButton
            label={kind === 'expense' ? 'Save expense' : kind === 'income' ? 'Record income' : 'Record transfer'}
            icon="check"
            loading={loading}
            onPress={handleSubmit}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 20 },
  label: { fontFamily: fonts.semiBold, fontSize: 12, marginTop: 16, marginBottom: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  accChip: { flexDirection: 'row', gap: 4, height: 38, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  signBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  saveCatBtn: { height: 34, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, marginTop: 14 },
  checkCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
