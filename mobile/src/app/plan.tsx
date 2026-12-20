import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { getCategories } from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type PlanKind = 'bill' | 'debt' | 'expected_income';

function isoOffsetDays(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export default function PlanCommitmentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { token, colors, refresh } = useSession();

  const [kind, setKind] = useState<PlanKind>('bill');
  const [debtDirection, setDebtDirection] = useState<'i_owe' | 'owed_to_me'>('i_owe');
  const [expenseCategories, setExpenseCategories] = useState<string[]>([]);
  const [selectedBillCat, setSelectedBillCat] = useState('Utilities & internet');
  const [incomeCategories, setIncomeCategories] = useState<string[]>([]);
  const [selectedIncomeCat, setSelectedIncomeCat] = useState('Salary');
  const [recurrence, setRecurrence] = useState<'once' | 'monthly' | 'termly'>('once');
  const [counterparty, setCounterparty] = useState('');
  const [amountText, setAmountText] = useState('');
  const [interestText, setInterestText] = useState('');
  const [interestMode, setInterestMode] = useState<'once' | 'per_repayment'>('once');
  const [dueDate, setDueDate] = useState(() => isoOffsetDays(7));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void getCategories('expense').then((list) => {
      const active = list.filter((c) => !c.archived).map((c) => c.name);
      setExpenseCategories(active);
      if (active.length > 0) setSelectedBillCat(active[0]);
    });
    void getCategories('income').then((list) => {
      const active = list.filter((c) => !c.archived).map((c) => c.name);
      setIncomeCategories(active);
      if (active.length > 0) setSelectedIncomeCat(active[0]);
    });
  }, []);

  const parsedAmt = Number.parseFloat(amountText.replace(/,/g, '')) || 0;
  const parsedInterest = Number.parseFloat(interestText.replace(/,/g, '')) || 0;
  const totalDebtPesewas = Math.round((parsedAmt + parsedInterest) * 100);

  const accent = kind === 'bill' ? colors.goldText : kind === 'debt' ? colors.debt : colors.income;
  const accentSoft = kind === 'bill' ? colors.goldSoft : kind === 'debt' ? colors.debtSoft : colors.incomeSoft;

  async function handleSave() {
    if (!token) return;
    setError(null);
    const amt = Math.round(Number.parseFloat(amountText.replace(/,/g, '')) * 100);
    const interest = Math.round((Number.parseFloat(interestText.replace(/,/g, '')) || 0) * 100);
    const effectiveTitle =
      kind === 'debt'
        ? counterparty.trim()
          ? debtDirection === 'i_owe'
            ? `Owe ${counterparty.trim()}`
            : `${counterparty.trim()} owes me`
          : ''
        : kind === 'expected_income'
          ? selectedIncomeCat
          : selectedBillCat;

    if (!effectiveTitle) {
      setError(kind === 'debt' ? 'Enter who this debt is with.' : 'Enter a clear title.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Enter an amount greater than zero.');
      return;
    }

    setLoading(true);
    try {
      await api.createCommitment(token, {
        requestId: newRequestId(),
        kind: kind === 'debt' && debtDirection === 'owed_to_me' ? 'expected_income' : kind,
        title: effectiveTitle,
        counterparty: kind === 'debt' ? counterparty.trim() || null : null,
        amountPesewas: amt,
        interestPesewas: kind === 'debt' ? interest : 0,
        interestMode: kind === 'debt' ? interestMode : null,
        dueDate,
        recurrence: kind === 'debt' ? 'flexible' : recurrence,
      });
      await refresh();
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not save commitment');
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.root, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader title="Plan commitment" subtitle="Reserve or track expected money" closeIcon="close" />

        <View style={styles.typeRow}>
          {(
            [
              ['bill', 'Bill', 'event-note', colors.goldText],
              ['debt', 'Debt', 'handshake', colors.debt],
              ['expected_income', 'Expected', 'schedule', colors.income],
            ] as const
          ).map(([k, label, icon, itemAccent]) => {
            const active = kind === k;
            return (
              <PressScale
                key={k}
                onPress={() => {
                  setKind(k);
                  setError(null);
                }}
                style={[
                  styles.typeCard,
                  {
                    backgroundColor: active ? itemAccent : colors.surface,
                    borderColor: active ? itemAccent : colors.border,
                  },
                ]}
              >
                <MaterialIcons name={icon} size={18} color={active ? '#FFFFFF' : colors.inkMuted} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>
                  {label}
                </Text>
              </PressScale>
            );
          })}
        </View>

        <SurfaceCard style={{ padding: 20, gap: 8, marginTop: 14, borderColor: accent, borderWidth: 1.5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: accent }}>
              {kind === 'bill' ? 'Amount to reserve' : kind === 'debt' ? 'Principal amount' : 'Expected amount'}
            </Text>
            <View style={[styles.badge, { backgroundColor: accentSoft }]}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: accent }}>
                {kind === 'bill' ? 'Reserved' : kind === 'debt' ? (debtDirection === 'i_owe' ? 'You owe' : 'Owed to you') : 'Excluded until confirmed'}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 22, color: accent }}>GH₵</Text>
            <TextInput
              value={amountText}
              onChangeText={setAmountText}
              keyboardType="decimal-pad"
              placeholder="0.00"
              placeholderTextColor={colors.inkSubtle}
              style={{ flex: 1, fontFamily: fonts.bold, fontSize: 38, color: colors.ink, fontVariant: ['tabular-nums'] }}
            />
          </View>
        </SurfaceCard>

        {kind === 'debt' ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} style={{ gap: 12, marginTop: 14 }}>
            <View style={styles.dirRow}>
              {(
                [
                  ['i_owe', 'I owe'],
                  ['owed_to_me', 'Owed to me'],
                ] as const
              ).map(([dir, label]) => {
                const active = debtDirection === dir;
                return (
                  <PressScale
                    key={dir}
                    onPress={() => setDebtDirection(dir)}
                    style={[
                      styles.dirBtn,
                      {
                        backgroundColor: active ? colors.debtSoft : colors.surface,
                        borderColor: active ? colors.debt : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: active ? colors.debt : colors.inkMuted }}>
                      {label}
                    </Text>
                  </PressScale>
                );
              })}
            </View>
          </Animated.View>
        ) : null}

        <SurfaceCard style={{ marginTop: 14 }}>
          {kind === 'debt' ? (
            <View style={styles.groupRow}>
              <Text style={[styles.label, { color: colors.inkSubtle }]}>
                {debtDirection === 'i_owe' ? 'Who do you owe?' : 'Who owes you?'}
              </Text>
              <TextInput
                value={counterparty}
                onChangeText={setCounterparty}
                placeholder="e.g. Ama"
                placeholderTextColor={colors.inkSubtle}
                style={[styles.input, { color: colors.ink }]}
              />
            </View>
          ) : (
            <>
              <View style={[styles.groupRow, { gap: 10 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.label, { color: colors.inkSubtle }]}>
                    {kind === 'expected_income' ? 'Income category' : 'Bill category'}
                  </Text>
                  <PressScale onPress={() => router.push('/categories' as never)}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.goldText }}>Manage</Text>
                  </PressScale>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(kind === 'expected_income' ? incomeCategories : expenseCategories).map((cat) => {
                    const selected = kind === 'expected_income' ? selectedIncomeCat : selectedBillCat;
                    const active = selected === cat;
                    const chipAccent = kind === 'expected_income' ? colors.income : colors.goldText;
                    return (
                      <PressScale
                        key={cat}
                        onPress={() =>
                          kind === 'expected_income' ? setSelectedIncomeCat(cat) : setSelectedBillCat(cat)
                        }
                        style={[
                          styles.catChip,
                          {
                            backgroundColor: active ? chipAccent : colors.soft,
                            borderColor: active ? chipAccent : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>
                          {cat}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <View style={[styles.groupRow, { gap: 8 }]}>
                <Text style={[styles.label, { color: colors.inkSubtle }]}>Repeat</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(
                    [
                      ['once', 'Once'],
                      ['monthly', 'Monthly'],
                      ['termly', 'Termly'],
                    ] as const
                  ).map(([rep, label]) => {
                    const active = recurrence === rep;
                    return (
                      <PressScale
                        key={rep}
                        onPress={() => setRecurrence(rep)}
                        style={[
                          styles.modeBtn,
                          {
                            backgroundColor: active ? colors.strong : colors.soft,
                            borderColor: active ? colors.strong : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: active ? '#FFFFFF' : colors.ink }}>
                          {label}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
            </>
          )}

          {kind === 'debt' ? (
            <>
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <View style={styles.groupRow}>
                <Text style={[styles.label, { color: colors.inkSubtle }]}>Fixed interest (GH₵, optional)</Text>
                <TextInput
                  value={interestText}
                  onChangeText={setInterestText}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={colors.inkSubtle}
                  style={[styles.input, { color: colors.ink }]}
                />
              </View>
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <View style={[styles.groupRow, { gap: 8 }]}>
                <Text style={[styles.label, { color: colors.inkSubtle }]}>Charge interest</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {(['once', 'per_repayment'] as const).map((m) => (
                    <PressScale
                      key={m}
                      onPress={() => setInterestMode(m)}
                      style={[
                        styles.modeBtn,
                        {
                          backgroundColor: interestMode === m ? colors.debt : colors.soft,
                          borderColor: interestMode === m ? colors.debt : colors.border,
                        },
                      ]}
                    >
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: interestMode === m ? '#FFFFFF' : colors.ink }}>
                        {m === 'once' ? 'Once for debt' : 'Per repayment'}
                      </Text>
                    </PressScale>
                  ))}
                </View>
              </View>
            </>
          ) : null}

          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <CalendarDateField label="Due date" value={dueDate} onChange={setDueDate} />
        </SurfaceCard>

        {kind === 'debt' && parsedAmt > 0 ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} style={[styles.summaryPill, { backgroundColor: colors.debtSoft }]}>
            <MaterialIcons name="info" size={16} color={colors.debt} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.debt, flex: 1 }}>
              {debtDirection === 'i_owe'
                ? `You owe ${counterparty.trim() || 'them'} ${formatGHS(totalDebtPesewas)} total.`
                : `${counterparty.trim() || 'They'} owe you ${formatGHS(totalDebtPesewas)} total.`}
            </Text>
          </Animated.View>
        ) : null}

        {error ? (
          <View style={[styles.errBox, { backgroundColor: colors.expenseSoft }]}>
            <MaterialIcons name="error-outline" size={18} color={colors.expense} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 22 }}>
          <PrimaryButton label="Save plan" icon="check" loading={loading} onPress={handleSave} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 20 },
  typeRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  typeCard: {
    flex: 1,
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderCurve: 'continuous',
  },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  dirRow: { flexDirection: 'row', gap: 10 },
  dirBtn: { flex: 1, minHeight: 46, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  groupRow: { paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  label: { fontFamily: fonts.medium, fontSize: 12 },
  input: { fontFamily: fonts.semiBold, fontSize: 15, paddingVertical: 2 },
  modeBtn: { flex: 1, minHeight: 42, borderRadius: 11, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  catChip: { height: 36, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  dateChip: { height: 32, paddingHorizontal: 12, borderRadius: 9, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  summaryPill: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, marginTop: 12 },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, marginTop: 14 },
});
