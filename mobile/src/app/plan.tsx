import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { addCustomCategory, ensureSubscriptionCategory, getCategories } from '@/data/cache';
import { ensureRemindersEnabled } from '@/data/reminders';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type PlanKind = 'bill' | 'subscription' | 'debt' | 'expected_income';

function parseMoneyPesewas(raw: string): number | null {
  const normalized = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(pesewas) ? pesewas : null;
}

const SUB_PRESETS = ['Netflix', 'Spotify', 'iCloud+', 'YouTube', 'MTN Fibre', 'Gym'];

function isoOffsetDays(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

function advanceDateOneMonth(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const month = Number(match[2]); // 1-12
  const day = Number(match[3]);
  const nextMonthIndex = month; // 0-indexed next month
  const targetYear = year + Math.floor(nextMonthIndex / 12);
  const targetMonth = nextMonthIndex % 12; // 0-11
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDay);
  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export default function PlanCommitmentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    editId?: string;
    kind?: string;
    title?: string;
    amountPesewas?: string;
    dueDate?: string;
    recurrence?: string;
    counterparty?: string;
    defaultAccountId?: string;
    interestPesewas?: string;
    interestMode?: string;
    termMonths?: string;
    debtDirection?: string;
  }>();
  const editId = params.editId || null;
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { token, user, summary, colors, refresh } = useSession();

  const initialKind: PlanKind =
    params.kind === 'subscription' || params.kind === 'debt' || params.kind === 'expected_income'
      ? params.kind
      : 'bill';

  const [kind, setKind] = useState<PlanKind>(initialKind);
  const [subName, setSubName] = useState(() => (initialKind === 'subscription' && params.title ? params.title : ''));
  const [subAccountId, setSubAccountId] = useState<string | null>(() => params.defaultAccountId || summary?.accounts[0]?.id || null);
  const [debtDirection, setDebtDirection] = useState<'i_owe' | 'owed_to_me'>(() =>
    params.debtDirection === 'owed_to_me' ? 'owed_to_me' : 'i_owe'
  );
  const [expenseCategories, setExpenseCategories] = useState<string[]>([]);
  const [subscriptionCategories, setSubscriptionCategories] = useState<string[]>([]);
  const [selectedBillCat, setSelectedBillCat] = useState(() =>
    initialKind === 'bill' && params.title ? params.title : 'Utilities & internet'
  );
  const [incomeCategories, setIncomeCategories] = useState<string[]>([]);
  const [selectedIncomeCat, setSelectedIncomeCat] = useState(() =>
    initialKind === 'expected_income' && params.title ? params.title : 'Salary'
  );
  const [addingCat, setAddingCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [recurrence, setRecurrence] = useState<'once' | 'monthly' | 'termly'>(() =>
    params.recurrence === 'monthly' || params.recurrence === 'termly' ? params.recurrence : 'once'
  );
  const [counterparty, setCounterparty] = useState(() => params.counterparty || '');
  const [amountText, setAmountText] = useState(() => {
    const p = Number(params.amountPesewas);
    return Number.isFinite(p) && p > 0 ? (p / 100).toFixed(2) : '';
  });
  const [interestText, setInterestText] = useState(() => (Number(params.interestPesewas || 0) / 100).toFixed(2));
  const [interestMode, setInterestMode] = useState<'once' | 'per_repayment'>(params.interestMode === 'per_repayment' ? 'per_repayment' : 'once');
  const [termMonths, setTermMonths] = useState(Number(params.termMonths) || 3);
  const [dueDate, setDueDate] = useState(() => (params.dueDate ? params.dueDate.slice(0, 10) : isoOffsetDays(7)));
  const [pastSubModalVisible, setPastSubModalVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void getCategories('expense', user?.id).then((list) => {
        const active = list.filter((c) => !c.archived);
        const names = active.map((c) => c.name);
        setExpenseCategories(names);
        setSubscriptionCategories(active.filter((c) => c.isSubscription).map((c) => c.name));
        if (names.length > 0 && !names.includes(selectedBillCat)) setSelectedBillCat(names[0]);
      });
      void getCategories('income', user?.id).then((list) => {
        const active = list.filter((c) => !c.archived).map((c) => c.name);
        setIncomeCategories(active);
        if (active.length > 0 && !active.includes(selectedIncomeCat)) setSelectedIncomeCat(active[0]);
      });
    }, [selectedBillCat, selectedIncomeCat, user?.id])
  );

  const accounts = summary?.accounts ?? [];
  const resolvedSubAccountId =
    subAccountId && accounts.some((a) => a.id === subAccountId)
      ? subAccountId
      : (accounts[0]?.id ?? null);

  const previewAmtPesewas = parseMoneyPesewas(amountText) ?? 0;
  const previewInterestPesewas = parseMoneyPesewas(interestText) ?? 0;
  const totalDebtPesewas = previewAmtPesewas + previewInterestPesewas;

  const accent =
    kind === 'bill'
      ? colors.goldText
      : kind === 'subscription'
        ? colors.info
        : kind === 'debt'
          ? colors.debt
          : colors.income;
  const accentSoft =
    kind === 'bill'
      ? colors.goldSoft
      : kind === 'subscription'
        ? colors.infoSoft
        : kind === 'debt'
          ? colors.debtSoft
          : colors.incomeSoft;

  async function handleAddInlinePlanCategory() {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setAddingCat(false);
      return;
    }
    try {
      const targetKind = kind === 'expected_income' ? 'income' : 'expense';
      const updated = await addCustomCategory(targetKind, trimmed, false, user?.id);
      const matched = updated.find((c) => c.toLowerCase() === trimmed.toLowerCase()) ?? trimmed;
      if (targetKind === 'income') {
        setIncomeCategories(updated);
        setSelectedIncomeCat(matched);
      } else {
        setExpenseCategories(updated);
        setSelectedBillCat(matched);
      }
      setNewCatName('');
      setAddingCat(false);
    } catch {
      setError('Could not add category.');
    }
  }

  async function commitSave(effectiveDueDate: string) {
    if (loading || !token) return;
    setError(null);
    const amt = parseMoneyPesewas(amountText);
    const interestTrimmed = interestText.trim();
    const interest = interestTrimmed === '' ? 0 : parseMoneyPesewas(interestTrimmed);
    const effectiveTitle =
      kind === 'subscription'
        ? subName.trim()
        : kind === 'debt'
          ? counterparty.trim()
            ? debtDirection === 'i_owe'
              ? `Owe ${counterparty.trim()}`
              : `${counterparty.trim()} owes me`
            : ''
          : kind === 'expected_income'
            ? selectedIncomeCat
            : selectedBillCat;

    if (!effectiveTitle || amt === null || amt <= 0) return;
    const safeInterest = kind === 'debt' ? (interest ?? 0) : 0;

    setLoading(true);
    try {
      const saveDueDate = kind === 'debt' && !editId ? isoOffsetDays(0) : effectiveDueDate;
      if (editId) {
        await api.updateCommitment(token, editId, {
          title: effectiveTitle,
          amountPesewas: amt,
          interestPesewas: safeInterest,
          interestMode: kind === 'debt' ? interestMode : null,
          termMonths,
          dueDate: saveDueDate,
          recurrence: kind === 'subscription' ? 'monthly' : kind === 'debt' ? 'flexible' : recurrence,
          counterparty: kind === 'debt' ? counterparty.trim() || null : null,
          defaultAccountId: kind === 'subscription' ? resolvedSubAccountId : null,
        });
      } else {
        await api.createCommitment(token, {
          requestId: newRequestId(),
          kind,
          debtDirection: kind === 'debt' ? debtDirection : undefined,
          loanAccountId: kind === 'debt' && debtDirection === 'owed_to_me' ? resolvedSubAccountId : null,
          termMonths,
          title: effectiveTitle,
          counterparty: kind === 'debt' ? counterparty.trim() || null : null,
          amountPesewas: amt,
          interestPesewas: safeInterest,
          interestMode: kind === 'debt' ? interestMode : null,
          dueDate: saveDueDate,
          recurrence: kind === 'subscription' ? 'monthly' : kind === 'debt' ? 'flexible' : recurrence,
          defaultAccountId: kind === 'subscription' ? resolvedSubAccountId : null,
        });
      }
      if (kind === 'subscription') {
        await ensureSubscriptionCategory(effectiveTitle, user?.id).catch(() => {});
      }
      if (user) {
        await ensureRemindersEnabled(user.id).catch(() => {});
      }
      setPastSubModalVisible(false);
      await refresh();
      router.back();
    } catch (e) {
      setPastSubModalVisible(false);
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not save commitment');
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (loading || !token) return;
    setError(null);
    const amt = parseMoneyPesewas(amountText);
    const interestTrimmed = interestText.trim();
    const interest = interestTrimmed === '' ? 0 : parseMoneyPesewas(interestTrimmed);
    const effectiveTitle =
      kind === 'subscription'
        ? subName.trim()
        : kind === 'debt'
          ? counterparty.trim()
            ? debtDirection === 'i_owe'
              ? `Owe ${counterparty.trim()}`
              : `${counterparty.trim()} owes me`
            : ''
          : kind === 'expected_income'
            ? selectedIncomeCat
            : selectedBillCat;

    if (!effectiveTitle) {
      setError(
        kind === 'subscription'
          ? 'Enter the subscription name.'
          : kind === 'debt'
            ? 'Enter who this debt is with.'
            : 'Enter a clear title.'
      );
      return;
    }
    if (amt === null || amt <= 0) {
      setError('Enter a valid amount greater than zero (e.g. 25.00).');
      return;
    }
    if (kind === 'debt' && (interest === null || interest < 0)) {
      setError('Enter a valid non-negative interest amount (e.g. 0.00).');
      return;
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    if (kind === 'subscription' && dueDate < todayIso) {
      setPastSubModalVisible(true);
      return;
    }

    await commitSave(dueDate);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.root, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader
          title={editId ? 'Edit commitment' : 'Plan commitment'}
          subtitle={editId ? 'Update saved details' : 'Reserve or track expected money'}
          closeIcon="close"
        />

        <View style={styles.typeRow}>
          {(
            [
              ['bill', 'Bill', 'event-note', colors.goldText],
              ['subscription', 'Sub', 'repeat', colors.info],
              ['debt', 'Debt', 'handshake', colors.debt],
              ['expected_income', 'Income', 'schedule', colors.income],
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
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                  {label}
                </Text>
              </PressScale>
            );
          })}
        </View>

        <SurfaceCard style={{ padding: 20, gap: 8, marginTop: 14, borderColor: accent, borderWidth: 1.5 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: accent }}>
              {kind === 'subscription'
                ? 'Monthly fee'
                : kind === 'bill'
                  ? 'Amount to reserve'
                  : kind === 'debt'
                    ? 'Principal amount'
                    : 'Expected amount'}
            </Text>
            <View style={[styles.badge, { backgroundColor: accentSoft }]}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: accent }}>
                {kind === 'subscription'
                  ? 'Monthly · Confirm first'
                  : kind === 'bill'
                    ? 'Reserved'
                    : kind === 'debt'
                      ? debtDirection === 'i_owe'
                        ? 'You owe'
                        : 'Owed to you'
                      : 'Excluded until confirmed'}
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
                    disabled={Boolean(editId)}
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
          {kind === 'subscription' ? (
            <>
              <View style={[styles.groupRow, { gap: 10 }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[styles.label, { color: colors.inkSubtle }]}>Subscription name</Text>
                  <PressScale onPress={() => router.push('/categories' as never)}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.info }}>Manage</Text>
                  </PressScale>
                </View>
                <TextInput
                  value={subName}
                  onChangeText={setSubName}
                  maxLength={120}
                  placeholder="Type any name (e.g. Cloud Subscription)"
                  placeholderTextColor={colors.inkSubtle}
                  style={[styles.input, { color: colors.ink }]}
                />
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                  {(subscriptionCategories.length > 0
                    ? Array.from(new Set([...subscriptionCategories, ...SUB_PRESETS]))
                    : SUB_PRESETS
                  ).map((preset) => {
                    const active = subName.trim().toLowerCase() === preset.toLowerCase();
                    return (
                      <PressScale
                        key={preset}
                        onPress={() => setSubName(preset)}
                        style={[
                          styles.catChip,
                          {
                            backgroundColor: active ? colors.info : colors.soft,
                            borderColor: active ? colors.info : colors.border,
                          },
                        ]}
                      >
                        <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                          {preset}
                        </Text>
                      </PressScale>
                    );
                  })}
                </View>
              </View>
              {(summary?.accounts.length ?? 0) > 0 ? (
                <>
                  <View style={{ height: 1, backgroundColor: colors.divider }} />
                  <View style={[styles.groupRow, { gap: 8 }]}>
                    <Text style={[styles.label, { color: colors.inkSubtle }]}>Pay from account</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {accounts.map((acc) => {
                        const active = resolvedSubAccountId === acc.id;
                        return (
                          <PressScale
                            key={acc.id}
                            onPress={() => setSubAccountId(acc.id)}
                            style={[
                              styles.catChip,
                              {
                                backgroundColor: active ? colors.strong : colors.soft,
                                borderColor: active ? colors.strong : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                              {acc.name}
                            </Text>
                          </PressScale>
                        );
                      })}
                    </View>
                  </View>
                </>
              ) : null}
            </>
          ) : kind === 'debt' ? (
            <>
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
              {debtDirection === 'owed_to_me' && (summary?.accounts.length ?? 0) > 0 ? (
                <>
                  <View style={{ height: 1, backgroundColor: colors.divider }} />
                  <View style={[styles.groupRow, { gap: 8 }]}>
                    <Text style={[styles.label, { color: colors.inkSubtle }]}>Loaned from account</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                      {accounts.map((acc) => {
                        const active = resolvedSubAccountId === acc.id;
                        return (
                          <PressScale
                            key={acc.id}
                            onPress={() => setSubAccountId(acc.id)}
                            style={[
                              styles.catChip,
                              {
                                backgroundColor: active ? colors.debt : colors.soft,
                                borderColor: active ? colors.debt : colors.border,
                              },
                            ]}
                          >
                            <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: active ? '#FFFFFF' : colors.ink }}>
                              {acc.name}
                            </Text>
                          </PressScale>
                        );
                      })}
                    </View>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                      Deducts {previewAmtPesewas > 0 ? formatGHS(previewAmtPesewas) : 'the principal'} from this account now. When repaid, you choose which account receives it.
                    </Text>
                  </View>
                </>
              ) : null}
            </>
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
                  <PressScale
                    onPress={() => setAddingCat((v) => !v)}
                    accessibilityLabel="Add new category"
                    style={[
                      styles.catChip,
                      {
                        flexDirection: 'row',
                        gap: 4,
                        backgroundColor: addingCat ? colors.surface : colors.soft,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <MaterialIcons name="add" size={15} color={colors.ink} />
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>New</Text>
                  </PressScale>
                </View>
                {addingCat ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                    <TextInput
                      autoFocus
                      value={newCatName}
                      onChangeText={setNewCatName}
                      placeholder={kind === 'expected_income' ? 'New income category' : 'New bill category'}
                      placeholderTextColor={colors.inkSubtle}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleAddInlinePlanCategory()}
                      style={{
                        flex: 1,
                        fontFamily: fonts.medium,
                        fontSize: 14,
                        color: colors.ink,
                        backgroundColor: colors.soft,
                        borderRadius: 10,
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                      }}
                    />
                    <PressScale
                      onPress={() => void handleAddInlinePlanCategory()}
                      style={[styles.catChip, { backgroundColor: colors.strong, borderColor: colors.strong }]}
                    >
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: '#FFFFFF' }}>Add</Text>
                    </PressScale>
                  </View>
                ) : null}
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
              {recurrence === 'termly' && (
                <View style={styles.groupRow}>
                  <Text style={[styles.label, { color: colors.inkSubtle }]}>Repeat every {termMonths} months</Text>
                  <View style={styles.dirRow}>
                    {[2, 3, 4, 6].map((months) => (
                      <PressScale key={months} onPress={() => setTermMonths(months)} style={[styles.modeBtn, { backgroundColor: termMonths === months ? colors.strong : colors.soft }]}>
                        <Text style={{ color: termMonths === months ? '#FFFFFF' : colors.ink }}>{months}</Text>
                      </PressScale>
                    ))}
                  </View>
                </View>
              )}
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

          {kind !== 'debt' ? (
            <>
              <View style={{ height: 1, backgroundColor: colors.divider }} />
              <CalendarDateField
                label={kind === 'subscription' ? 'Monthly billing date' : 'Due date'}
                value={dueDate}
                onChange={setDueDate}
              />
            </>
          ) : null}
        </SurfaceCard>

        {kind === 'subscription' ? (
          <View style={[styles.summaryPill, { backgroundColor: colors.infoSoft }]}>
            <MaterialIcons name="event-repeat" size={16} color={colors.info} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.info, flex: 1 }}>
              On {dueDate}, Cashflow asks if it has been paid before deducting money.
            </Text>
          </View>
        ) : null}

        {kind === 'debt' && previewAmtPesewas > 0 ? (
          <Animated.View entering={reduced ? undefined : FadeIn.duration(160)} style={[styles.summaryPill, { backgroundColor: colors.debtSoft }]}>
            <MaterialIcons name="info" size={16} color={colors.debt} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.debt, flex: 1 }}>
              {interestMode === 'per_repayment' && previewInterestPesewas > 0
                ? debtDirection === 'i_owe'
                  ? `You owe ${counterparty.trim() || 'them'} ${formatGHS(previewAmtPesewas)} principal + ${formatGHS(previewInterestPesewas)} interest per repayment.`
                  : `${counterparty.trim() || 'They'} owe you ${formatGHS(previewAmtPesewas)} principal + ${formatGHS(previewInterestPesewas)} interest per repayment.`
                : debtDirection === 'i_owe'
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

      <Modal
        visible={pastSubModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!loading) setPastSubModalVisible(false); }}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => { if (!loading) setPastSubModalVisible(false); }}
          />
          <SurfaceCard style={styles.modalCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.infoSoft, alignItems: 'center', justifyContent: 'center' }}>
                <MaterialIcons name="event-repeat" size={20} color={colors.info} />
              </View>
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>
                Paid for this month?
              </Text>
            </View>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.inkMuted }}>
              {dueDate} is in the past. Have you already paid {subName.trim() || 'this subscription'} for the current month?
            </Text>
            <View style={{ gap: 10, marginTop: 4 }}>
              <PrimaryButton
                label="Yes, remind me next month"
                icon="check"
                loading={loading}
                onPress={() => void commitSave(advanceDateOneMonth(dueDate))}
              />
              <PressScale
                disabled={loading}
                onPress={() => void commitSave(dueDate)}
                style={[
                  styles.modalSecondaryBtn,
                  { backgroundColor: colors.expenseSoft, borderColor: 'rgba(158, 58, 38, 0.25)' },
                ]}
              >
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.expense }}>
                  No, remind me daily at 9:00 AM
                </Text>
              </PressScale>
            </View>
          </SurfaceCard>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 20 },
  typeRow: { flexDirection: 'row', gap: 8, marginTop: 16 },
  typeCard: {
    flex: 1,
    minHeight: 58,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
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
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(9, 26, 20, 0.54)', justifyContent: 'center', paddingHorizontal: 20 },
  modalCard: { padding: 20, gap: 14, borderRadius: 22 },
  modalSecondaryBtn: { minHeight: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
});
