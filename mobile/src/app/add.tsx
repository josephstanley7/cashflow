import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { AnimatedCheckmark, OdometerText } from '@/components/ui/MotionPrimitives';
import { api, ApiError } from '@/data/api';
import { addCustomCategory, getCategories } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type TxKind = 'expense' | 'income' | 'transfer';

function parseMoneyPesewas(raw: string): number | null {
  const normalized = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(pesewas) ? pesewas : null;
}

export default function AddTransactionScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ kind?: string }>();
  const { token, user, summary, colors, refresh } = useSession();

  const accounts = useMemo(() => summary?.accounts ?? [], [summary?.accounts]);
  const kind: TxKind =
    params.kind === 'income' || params.kind === 'transfer' ? params.kind : 'expense';

  const [amountText, setAmountText] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [destinationId, setDestinationId] = useState(accounts[1]?.id ?? '');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [financialDate, setFinancialDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savedAmount, setSavedAmount] = useState<number | null>(null);
  const [requestId, setRequestId] = useState(() => newRequestId());

  const resetErrorForEdit = useCallback(() => {
    if (error) {
      setError(null);
      setRequestId(newRequestId());
    }
  }, [error]);

  const resolvedAccountId = useMemo(() => {
    if (accounts.some((a) => a.id === accountId)) return accountId;
    return accounts[0]?.id ?? '';
  }, [accounts, accountId]);

  const resolvedDestinationId = useMemo(() => {
    if (kind !== 'transfer') return '';
    if (destinationId && destinationId !== resolvedAccountId && accounts.some((a) => a.id === destinationId)) {
      return destinationId;
    }
    return accounts.find((a) => a.id !== resolvedAccountId)?.id ?? '';
  }, [accounts, destinationId, resolvedAccountId, kind]);

  useFocusEffect(
    useCallback(() => {
      if (kind === 'transfer') return;
      void getCategories(kind, user?.id).then((list) => {
        const active = list.filter((c) => !c.archived).map((c) => c.name);
        setCategories(active);
        setCategory((prev) => (prev && active.includes(prev) ? prev : active[0] ?? ''));
      });
    }, [kind, user?.id])
  );

  async function handleAddInlineCategory() {
    if (kind === 'transfer') return;
    const trimmed = newCategoryName.trim();
    if (!trimmed) {
      setAddingCategory(false);
      return;
    }
    try {
      const updated = await addCustomCategory(kind, trimmed, false, user?.id);
      setCategories(updated);
      const matched = updated.find((c) => c.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
      selectCategory(matched);
      setNewCategoryName('');
      setAddingCategory(false);
      void Haptics.selectionAsync();
    } catch {
      setError('Could not add category.');
    }
  }

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === resolvedAccountId) ?? accounts[0],
    [accounts, resolvedAccountId]
  );

  const todayIso = new Date().toISOString().slice(0, 10);
  const matchedSub = useMemo(() => {
    if (kind !== 'expense' || !category) return null;
    return (
      (summary?.pendingCommitments ?? []).find(
        (c) =>
          c.kind === 'subscription' &&
          c.status === 'pending' &&
          (c.dueDate || '').slice(0, 10) <= todayIso &&
          c.title.toLowerCase() === category.trim().toLowerCase()
      ) ?? null
    );
  }, [kind, category, summary?.pendingCommitments, todayIso]);

  function selectCategory(cat: string) {
    void Haptics.selectionAsync();
    resetErrorForEdit();
    setCategory(cat);
    if (kind !== 'expense') return;
    const sub = (summary?.pendingCommitments ?? []).find(
      (c) =>
        c.kind === 'subscription' &&
        c.status === 'pending' &&
        (c.dueDate || '').slice(0, 10) <= todayIso &&
        c.title.toLowerCase() === cat.trim().toLowerCase()
    );
    if (sub) {
      setAmountText((sub.amountPesewas / 100).toFixed(2));
      if (sub.defaultAccountId && accounts.some((a) => a.id === sub.defaultAccountId)) {
        setAccountId(sub.defaultAccountId);
      }
    }
  }

  function selectFromAccount(nextId: string) {
    void Haptics.selectionAsync();
    resetErrorForEdit();
    setAccountId(nextId);
    if (kind === 'transfer' && destinationId === nextId) {
      const other = accounts.find((a) => a.id !== nextId);
      setDestinationId(other?.id ?? '');
    }
  }

  const accentColor = kind === 'expense' ? colors.expense : kind === 'income' ? colors.income : colors.info;
  const accentSoft = kind === 'expense' ? colors.expenseSoft : kind === 'income' ? colors.incomeSoft : colors.infoSoft;

  async function handleSubmit() {
    if (loading || !token) return;
    setError(null);
    const pesewas = parseMoneyPesewas(amountText);
    if (pesewas === null || pesewas <= 0) {
      setError('Enter a valid amount greater than zero (e.g. 25.00).');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (!activeAccount) {
      setError('Create an account first.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if (kind === 'transfer' && (!resolvedDestinationId || resolvedDestinationId === activeAccount.id)) {
      setError('Choose a different destination account for a transfer.');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }
    if ((kind === 'expense' || kind === 'transfer') && pesewas > activeAccount.balancePesewas) {
      setError(`Insufficient balance in ${activeAccount.name} (${formatGHS(activeAccount.balancePesewas)} available).`);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    if (matchedSub && pesewas !== matchedSub.amountPesewas) {
      setError(
        `${matchedSub.title} is a monthly subscription set to ${formatGHS(matchedSub.amountPesewas)}. Use that exact amount so it matches your subscription.`
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setLoading(true);
    try {
      if (matchedSub) {
        await api.confirmCommitment(token, matchedSub.id, {
          requestId,
          accountId: activeAccount.id,
          actualPesewas: matchedSub.amountPesewas,
        });
      } else {
        await api.postTransaction(token, {
          requestId,
          kind,
          amountPesewas: pesewas,
          accountId: activeAccount.id,
          destinationId: kind === 'transfer' ? resolvedDestinationId : null,
          category: kind === 'transfer' ? 'Transfer' : category.trim() || null,
          note: note.trim() || null,
          financialDate,
        });
      }
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await refresh();
      setSavedAmount(pesewas);
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not save transaction');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      setLoading(false);
    }
  }

  if (savedAmount !== null) {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <ModalHeader title="Transaction recorded" subtitle="Ledger updated" closeIcon="close" />
        <SurfaceCard style={{ padding: 28, gap: 12, marginTop: 20, alignItems: 'center' }}>
          <AnimatedCheckmark size={56} color={colors.income} bgColor={colors.incomeSoft} />
          <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.ink, textAlign: 'center' }}>{note || category || kind}</Text>
          <OdometerText
            value={kind === 'expense' ? formatGHS(-savedAmount) : formatGHS(savedAmount, { signed: kind === 'income' })}
            style={{
              fontFamily: fonts.bold,
              fontSize: 34,
              letterSpacing: -0.9,
              color: accentColor,
              fontVariant: ['tabular-nums'],
            }}
          />
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted, textAlign: 'center' }}>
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

        <SurfaceCard style={{ width: '100%', padding: 20, gap: 8, marginTop: 14, borderColor: accentColor, borderWidth: 1.5 }}>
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
              onChangeText={(text) => {
                resetErrorForEdit();
                setAmountText(text);
              }}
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
                onPress={() => selectFromAccount(acc.id)}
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
                  const active = resolvedDestinationId === acc.id;
                  return (
                    <PressScale
                      key={acc.id}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        resetErrorForEdit();
                        setDestinationId(acc.id);
                      }}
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
              const destAcc = accounts.find((a) => a.id === resolvedDestinationId);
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
                    onPress={() => selectCategory(cat)}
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
              <PressScale
                onPress={() => {
                  void Haptics.selectionAsync();
                  setAddingCategory((v) => !v);
                }}
                accessibilityLabel="Add new category"
                style={[
                  styles.accChip,
                  {
                    backgroundColor: addingCategory ? colors.soft : colors.surface,
                    borderColor: colors.border,
                  },
                ]}
              >
                <MaterialIcons name="add" size={16} color={colors.ink} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>New</Text>
              </PressScale>
            </View>
            {addingCategory ? (
              <SurfaceCard style={{ marginTop: 10, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TextInput
                  autoFocus
                  value={newCategoryName}
                  onChangeText={setNewCategoryName}
                  placeholder={kind === 'expense' ? 'New expense category' : 'New income category'}
                  placeholderTextColor={colors.inkSubtle}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleAddInlineCategory()}
                  style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.ink, paddingHorizontal: 6 }}
                />
                <PressScale
                  onPress={() => void handleAddInlineCategory()}
                  style={[styles.saveCatBtn, { backgroundColor: colors.strong }]}
                >
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: '#FFFFFF' }}>Add</Text>
                </PressScale>
              </SurfaceCard>
            ) : null}
            {matchedSub ? (
              <View style={[styles.subNotice, { backgroundColor: colors.infoSoft }]}>
                <MaterialIcons name="repeat" size={16} color={colors.info} />
                <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.info, flex: 1 }}>
                  {matchedSub.title} is a monthly subscription set to {formatGHS(matchedSub.amountPesewas)} (due {(matchedSub.dueDate || '').slice(0, 10)}). Saving confirms this cycle.
                </Text>
              </View>
            ) : null}
          </>
        )}

        <SurfaceCard style={{ width: '100%', marginTop: 14 }}>
          <CalendarDateField
            label="Date"
            value={financialDate}
            onChange={(d) => {
              resetErrorForEdit();
              setFinancialDate(d);
            }}
          />
          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <View style={{ padding: 16, gap: 4 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Note (optional)</Text>
            <TextInput
              value={note}
              onChangeText={(text) => {
                resetErrorForEdit();
                setNote(text);
              }}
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

        <View style={{ width: '100%', marginTop: 22 }}>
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
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, width: '100%' },
  accChip: { flexDirection: 'row', gap: 4, flexGrow: 1, minWidth: '28%', height: 38, paddingHorizontal: 14, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  signBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  saveCatBtn: { height: 34, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  errBox: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, marginTop: 14 },
  checkCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  subNotice: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, marginTop: 10 },
});
