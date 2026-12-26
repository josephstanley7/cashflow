import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import {
  GoalProgressRing,
  MonthClockChart,
  OrbitRingsChart,
  PaceArcChart,
} from '@/components/ui/InsightsCharts';
import { useToast } from '@/components/ui/MotionPrimitives';
import { api, type LedgerTransaction } from '@/data/api';
import {
  getBudgets,
  getCategories,
  getGoals,
  saveBudgets,
  saveGoals,
  type CategoryBudget,
  type SavingsGoal,
} from '@/data/cache';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

function parsePesewas(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.round(num * 100);
}

function formatMonthLabel(year: number, monthIndex: number): string {
  return new Date(year, monthIndex, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  });
}

function toMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

type InsightsTab = 'overview' | 'budgets' | 'goals';

function parseTab(raw?: string): InsightsTab {
  return raw === 'budgets' || raw === 'goals' || raw === 'overview' ? raw : 'overview';
}

export default function InsightsScreen() {
  const insets = useSafeAreaInsets();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { ready, token, user, summary, colors, refresh } = useSession();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<InsightsTab>(() => parseTab(tab));

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [monthIndex, setMonthIndex] = useState(now.getMonth());

  const [transactions, setTransactions] = useState<LedgerTransaction[]>(summary?.recentTransactions ?? []);
  const [expenseCategories, setExpenseCategories] = useState<string[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Inline budget form state
  const [addingBudget, setAddingBudget] = useState(false);
  const [budgetCategory, setBudgetCategory] = useState('');
  const [budgetLimitRaw, setBudgetLimitRaw] = useState('');

  // Inline goal form state
  const [addingGoal, setAddingGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTargetRaw, setGoalTargetRaw] = useState('');

  // Inline goal contribution state
  const [contributingGoalId, setContributingGoalId] = useState<string | null>(null);
  const [contributionRaw, setContributionRaw] = useState('');

  useEffect(() => {
    if (!token) return;
    let mounted = true;
    void Promise.all([
      api.getTransactions(token).catch(() => ({ transactions: summary?.recentTransactions ?? [] })),
      getCategories('expense', user?.id),
      getBudgets(user?.id),
      getGoals(user?.id),
    ]).then(([txRes, cats, loadedBudgets, loadedGoals]) => {
      if (!mounted) return;
      setTransactions(txRes.transactions);
      const activeCats = cats.filter((c) => !c.archived).map((c) => c.name);
      setExpenseCategories(activeCats);
      setBudgetCategory((prev) => prev || activeCats[0] || '');
      setBudgets(loadedBudgets);
      setGoals(loadedGoals);
    });
    return () => {
      mounted = false;
    };
  }, [token, user?.id, summary]);

  const monthKey = toMonthKey(year, monthIndex);
  const monthLabel = formatMonthLabel(year, monthIndex);

  const monthlyStats = useMemo(() => {
    let incomePesewas = 0;
    let spentPesewas = 0;
    const byCategory = new Map<string, number>();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const dailyTotalsPesewas = Array.from({ length: daysInMonth }, () => 0);

    for (const tx of transactions) {
      const dateStr = tx.financialDate || '';
      if (dateStr.slice(0, 7) !== monthKey) continue;
      const kind = tx.kind === 'reversal' ? tx.reversedKind : tx.kind;
      const sign = tx.kind === 'reversal' ? -1 : 1;
      if (kind === 'income') {
        incomePesewas += sign * tx.amountPesewas;
      } else if (kind === 'expense') {
        spentPesewas += sign * tx.amountPesewas;
        const cat = ((tx.kind === 'reversal' ? tx.reversedCategory : tx.category) || 'Uncategorized').trim() || 'Uncategorized';
        byCategory.set(cat, (byCategory.get(cat) ?? 0) + sign * tx.amountPesewas);
        const dayNum = Number.parseInt(dateStr.slice(8, 10), 10);
        if (Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= daysInMonth) {
          dailyTotalsPesewas[dayNum - 1] += sign * tx.amountPesewas;
        }
      }
    }

    const categories = Array.from(byCategory.entries())
      .map(([category, amountPesewas]) => ({
        category,
        amountPesewas,
        pct: spentPesewas > 0 ? Math.round((amountPesewas / spentPesewas) * 100) : 0,
      }))
      .sort((a, b) => b.amountPesewas - a.amountPesewas);

    const today = new Date();
    const isCurrentMonth = today.getFullYear() === year && today.getMonth() === monthIndex;
    const isPastMonth =
      year < today.getFullYear() || (year === today.getFullYear() && monthIndex < today.getMonth());
    const dayOfMonth = isCurrentMonth ? today.getDate() : isPastMonth ? daysInMonth : 1;

    return {
      incomePesewas,
      spentPesewas,
      netPesewas: incomePesewas - spentPesewas,
      byCategory,
      categories,
      daysInMonth,
      dayOfMonth,
      dailyTotalsPesewas,
    };
  }, [transactions, monthKey, year, monthIndex]);

  const totalPlanPesewas = useMemo(
    () => budgets.reduce((sum, b) => sum + b.limitPesewas, 0),
    [budgets]
  );

  const chartPalette = useMemo(
    () => [colors.income, colors.info, colors.gold, colors.debt, colors.expense],
    [colors.income, colors.info, colors.gold, colors.debt, colors.expense]
  );

  const orbitItems = useMemo(
    () =>
      budgets.map((b, idx) => ({
        name: b.category,
        spentPesewas: monthlyStats.byCategory.get(b.category) ?? 0,
        limitPesewas: b.limitPesewas,
        color: chartPalette[idx % chartPalette.length],
      })),
    [budgets, monthlyStats.byCategory, chartPalette]
  );

  function stepMonth(delta: number) {
    void Haptics.selectionAsync();
    const next = new Date(year, monthIndex + delta, 1);
    setYear(next.getFullYear());
    setMonthIndex(next.getMonth());
  }

  async function onRefresh() {
    if (!token) return;
    setRefreshing(true);
    try {
      await refresh();
      const txRes = await api.getTransactions(token);
      setTransactions(txRes.transactions);
    } catch {
      showToast('Could not refresh insights', 'error');
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSaveBudget() {
    const cat = budgetCategory.trim();
    const limitPesewas = parsePesewas(budgetLimitRaw);
    if (!cat) {
      showToast('Pick a category first', 'error');
      return;
    }
    if (limitPesewas <= 0) {
      showToast('Enter a valid monthly limit', 'error');
      return;
    }
    const existingIdx = budgets.findIndex((b) => b.category.toLowerCase() === cat.toLowerCase());
    const next =
      existingIdx >= 0
        ? budgets.map((b, i) => (i === existingIdx ? { category: cat, limitPesewas } : b))
        : [...budgets, { category: cat, limitPesewas }];
    setBudgets(next);
    await saveBudgets(next, user?.id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setBudgetLimitRaw('');
    setAddingBudget(false);
    showToast(`Budget saved for ${cat}`);
  }

  async function handleDeleteBudget(category: string) {
    void Haptics.selectionAsync();
    const next = budgets.filter((b) => b.category !== category);
    setBudgets(next);
    await saveBudgets(next, user?.id);
    showToast('Budget removed', 'info');
  }

  async function handleSaveGoal() {
    const title = goalTitle.trim();
    const targetPesewas = parsePesewas(goalTargetRaw);
    if (!title) {
      showToast('Enter a goal name', 'error');
      return;
    }
    if (targetPesewas <= 0) {
      showToast('Enter a valid target amount', 'error');
      return;
    }
    const newGoal: SavingsGoal = {
      id: newRequestId(),
      title,
      targetPesewas,
      savedPesewas: 0,
    };
    const next = [...goals, newGoal];
    setGoals(next);
    await saveGoals(next, user?.id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setGoalTitle('');
    setGoalTargetRaw('');
    setAddingGoal(false);
    showToast('Savings goal added');
  }

  async function handleAddContribution(goalId: string) {
    const addPesewas = parsePesewas(contributionRaw);
    if (addPesewas <= 0) {
      showToast('Enter an amount to add', 'error');
      return;
    }
    const next = goals.map((g) =>
      g.id === goalId ? { ...g, savedPesewas: g.savedPesewas + addPesewas } : g
    );
    setGoals(next);
    await saveGoals(next, user?.id);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setContributionRaw('');
    setContributingGoalId(null);
    showToast(`Added ${formatGHS(addPesewas)} to goal`);
  }

  async function handleDeleteGoal(goalId: string) {
    void Haptics.selectionAsync();
    const next = goals.filter((g) => g.id !== goalId);
    setGoals(next);
    await saveGoals(next, user?.id);
    if (contributingGoalId === goalId) {
      setContributingGoalId(null);
      setContributionRaw('');
    }
    showToast('Goal removed', 'info');
  }

  if (ready && !token) return <Redirect href="/onboarding" />;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 32) },
        ]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink} />}
      >
        <ModalHeader title="Insights & goals" />

        {/* Segmented tab switcher */}
        <View style={[styles.segmentedBar, { backgroundColor: colors.soft, borderColor: colors.border }]}>
          {(
            [
              ['overview', 'Overview'],
              ['budgets', 'Budgets'],
              ['goals', 'Goals'],
            ] as const
          ).map(([key, label]) => {
            const active = activeTab === key;
            return (
              <PressScale
                key={key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setActiveTab(key);
                }}
                style={[
                  styles.segmentedPill,
                  active ? { backgroundColor: colors.strong } : null,
                ]}
              >
                <Text
                  style={{
                    fontFamily: active ? fonts.bold : fonts.medium,
                    fontSize: 13,
                    color: active ? '#FFFFFF' : colors.inkMuted,
                  }}
                >
                  {label}
                </Text>
              </PressScale>
            );
          })}
        </View>

        {/* Month selector */}
        {activeTab === 'overview' || activeTab === 'budgets' ? (
          <SurfaceCard style={styles.monthBar}>
            <PressScale
              onPress={() => stepMonth(-1)}
              accessibilityLabel="Previous month"
              style={[styles.monthBtn, { backgroundColor: colors.soft }]}
            >
              <MaterialIcons name="chevron-left" size={22} color={colors.ink} />
            </PressScale>
            <Text style={[styles.monthLabel, { color: colors.ink }]}>{monthLabel}</Text>
            <PressScale
              onPress={() => stepMonth(1)}
              accessibilityLabel="Next month"
              style={[styles.monthBtn, { backgroundColor: colors.soft }]}
            >
              <MaterialIcons name="chevron-right" size={22} color={colors.ink} />
            </PressScale>
          </SurfaceCard>
        ) : null}

        {/* Section 1 — Monthly Cashflow */}
        {activeTab === 'overview' ? (
          <View style={{ gap: 10 }}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Monthly cashflow</Text>
          <SurfaceCard style={{ padding: 16, gap: 14 }}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={[styles.metricLabel, { color: colors.inkMuted }]}>Income</Text>
                <Text style={[styles.metricValue, { color: colors.income }]}>
                  {formatGHS(monthlyStats.incomePesewas)}
                </Text>
              </View>
              <View style={[styles.vDivider, { backgroundColor: colors.divider }]} />
              <View style={styles.summaryCol}>
                <Text style={[styles.metricLabel, { color: colors.inkMuted }]}>Spent</Text>
                <Text style={[styles.metricValue, { color: colors.expense }]}>
                  {formatGHS(monthlyStats.spentPesewas)}
                </Text>
              </View>
            </View>
            <View style={[styles.hDivider, { backgroundColor: colors.divider }]} />
            <View style={styles.netRow}>
              <Text style={[styles.metricLabel, { color: colors.inkMuted }]}>Net cashflow</Text>
              <Text
                style={[
                  styles.netValue,
                  { color: monthlyStats.netPesewas >= 0 ? colors.income : colors.expense },
                ]}
              >
                {formatGHS(monthlyStats.netPesewas, { signed: true })}
              </Text>
            </View>
          </SurfaceCard>

          <SurfaceCard style={{ padding: 16, gap: 10 }}>
            <Text style={[styles.cardSubhead, { color: colors.ink }]}>Spending pace</Text>
            <PaceArcChart
              spentPesewas={monthlyStats.spentPesewas}
              planPesewas={totalPlanPesewas}
              incomePesewas={monthlyStats.incomePesewas}
              dayOfMonth={monthlyStats.dayOfMonth}
              daysInMonth={monthlyStats.daysInMonth}
            />
          </SurfaceCard>

          <SurfaceCard style={{ padding: 16, gap: 10 }}>
            <Text style={[styles.cardSubhead, { color: colors.ink }]}>Month clock</Text>
            <MonthClockChart
              dailyTotalsPesewas={monthlyStats.dailyTotalsPesewas}
              dayOfMonth={monthlyStats.dayOfMonth}
              daysInMonth={monthlyStats.daysInMonth}
              totalSpentPesewas={monthlyStats.spentPesewas}
            />
          </SurfaceCard>

          <SurfaceCard style={{ padding: 16, gap: 12 }}>
            <Text style={[styles.cardSubhead, { color: colors.ink }]}>Spending by category</Text>
            {monthlyStats.categories.length === 0 ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
                No expenses recorded in {monthLabel}.
              </Text>
            ) : (
              monthlyStats.categories.map((item, idx) => (
                <View key={item.category} style={styles.rankedRow}>
                  <View
                    style={[
                      styles.rankedDot,
                      { backgroundColor: chartPalette[idx % chartPalette.length] },
                    ]}
                  />
                  <Text style={[styles.barTitle, { color: colors.ink, flex: 1 }]} numberOfLines={1}>
                    {item.category}
                  </Text>
                  <Text style={[styles.barAmount, { color: colors.inkMuted }]}>
                    {formatGHS(item.amountPesewas)} · {item.pct}%
                  </Text>
                </View>
              ))
            )}
          </SurfaceCard>
        </View>
        ) : null}

        {/* Section 2 — Monthly Category Budgets */}
        {activeTab === 'budgets' ? (
          <View style={{ gap: 10 }}>
          <View style={styles.sectionHead}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Monthly category budgets</Text>
            <PressScale
              onPress={() => {
                void Haptics.selectionAsync();
                setAddingBudget((v) => !v);
              }}
              style={[styles.smallActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MaterialIcons name={addingBudget ? 'close' : 'add'} size={16} color={colors.ink} />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.ink }}>
                {addingBudget ? 'Cancel' : 'Add budget'}
              </Text>
            </PressScale>
          </View>

          {addingBudget ? (
            <SurfaceCard style={{ padding: 16, gap: 12 }}>
              <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Category</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {expenseCategories.map((cat) => {
                  const active = budgetCategory === cat;
                  return (
                    <PressScale
                      key={cat}
                      onPress={() => {
                        void Haptics.selectionAsync();
                        setBudgetCategory(cat);
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.strong : colors.soft,
                          borderColor: active ? colors.strong : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontFamily: active ? fonts.semiBold : fonts.medium,
                          fontSize: 12,
                          color: active ? '#FFFFFF' : colors.ink,
                        }}
                      >
                        {cat}
                      </Text>
                    </PressScale>
                  );
                })}
              </ScrollView>

              <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Monthly limit (GH₵)</Text>
              <TextInput
                value={budgetLimitRaw}
                onChangeText={setBudgetLimitRaw}
                placeholder="e.g. 800"
                placeholderTextColor={colors.inkSubtle}
                keyboardType="decimal-pad"
                style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.soft }]}
              />
              <PrimaryButton label="Save budget" icon="check" onPress={() => void handleSaveBudget()} />
            </SurfaceCard>
          ) : null}

          {budgets.length === 0 ? (
            <SurfaceCard style={{ padding: 16 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
                Set monthly limits for categories like Food & groceries or Transport to track pacing.
              </Text>
            </SurfaceCard>
          ) : (
            <>
              <SurfaceCard style={{ padding: 16, gap: 12 }}>
                <Text style={[styles.cardSubhead, { color: colors.ink }]}>Budget rings</Text>
                <OrbitRingsChart items={orbitItems} />
              </SurfaceCard>

              <SurfaceCard style={{ padding: 16, gap: 14 }}>
              {budgets.map((b, idx) => {
                const spent = monthlyStats.byCategory.get(b.category) ?? 0;
                const ratio = b.limitPesewas > 0 ? spent / b.limitPesewas : 0;
                const pct = Math.round(ratio * 100);
                const barColor =
                  ratio > 1 ? colors.expense : ratio >= 0.85 ? colors.gold : colors.income;
                return (
                  <View key={b.category} style={{ gap: 8 }}>
                    <View style={styles.barHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.barTitle, { color: colors.ink }]}>{b.category}</Text>
                        <Text style={[styles.barSub, { color: colors.inkMuted }]}>
                          {formatGHS(spent)} of {formatGHS(b.limitPesewas)} ({pct}%)
                        </Text>
                      </View>
                      <Pressable
                        onPress={() => void handleDeleteBudget(b.category)}
                        hitSlop={8}
                        accessibilityLabel={`Delete ${b.category} budget`}
                      >
                        <MaterialIcons name="delete-outline" size={20} color={colors.inkSubtle} />
                      </Pressable>
                    </View>
                    <View style={[styles.barTrack, { backgroundColor: colors.soft }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            backgroundColor: barColor,
                            width: `${Math.min(100, Math.max(spent > 0 ? 4 : 0, pct))}%`,
                          },
                        ]}
                      />
                    </View>
                    {idx < budgets.length - 1 ? (
                      <View style={[styles.hDivider, { backgroundColor: colors.divider, marginTop: 4 }]} />
                    ) : null}
                  </View>
                );
              })}
              </SurfaceCard>
            </>
          )}
        </View>
        ) : null}

        {/* Section 3 — Savings Goals */}
        {activeTab === 'goals' ? (
          <View style={{ gap: 10 }}>
          <View style={styles.sectionHead}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Savings goals</Text>
            <PressScale
              onPress={() => {
                void Haptics.selectionAsync();
                setAddingGoal((v) => !v);
              }}
              style={[styles.smallActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MaterialIcons name={addingGoal ? 'close' : 'add'} size={16} color={colors.ink} />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.ink }}>
                {addingGoal ? 'Cancel' : 'New goal'}
              </Text>
            </PressScale>
          </View>

          {addingGoal ? (
            <SurfaceCard style={{ padding: 16, gap: 12 }}>
              <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Goal name</Text>
              <TextInput
                value={goalTitle}
                onChangeText={setGoalTitle}
                placeholder="e.g. Emergency fund"
                placeholderTextColor={colors.inkSubtle}
                style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.soft }]}
              />
              <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Target amount (GH₵)</Text>
              <TextInput
                value={goalTargetRaw}
                onChangeText={setGoalTargetRaw}
                placeholder="e.g. 5000"
                placeholderTextColor={colors.inkSubtle}
                keyboardType="decimal-pad"
                style={[styles.input, { color: colors.ink, borderColor: colors.border, backgroundColor: colors.soft }]}
              />
              <PrimaryButton label="Create goal" icon="flag" onPress={() => void handleSaveGoal()} />
            </SurfaceCard>
          ) : null}

          {goals.length === 0 ? (
            <SurfaceCard style={{ padding: 16 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
                Create a savings target for rent, school fees, or an emergency buffer and log progress here.
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard style={{ padding: 16, gap: 14 }}>
              {goals.map((g, idx) => {
                const pct = g.targetPesewas > 0 ? Math.round((g.savedPesewas / g.targetPesewas) * 100) : 0;
                const isContributing = contributingGoalId === g.id;
                return (
                  <View key={g.id} style={{ gap: 10 }}>
                    <View style={styles.barHeader}>
                      <GoalProgressRing savedPesewas={g.savedPesewas} targetPesewas={g.targetPesewas} size={56} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.barTitle, { color: colors.ink }]}>{g.title}</Text>
                        <Text style={[styles.barSub, { color: colors.inkMuted }]}>
                          {formatGHS(g.savedPesewas)} / {formatGHS(g.targetPesewas)} ({pct}%)
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <PressScale
                          onPress={() => {
                            void Haptics.selectionAsync();
                            setContributingGoalId(isContributing ? null : g.id);
                            setContributionRaw('');
                          }}
                          style={[
                            styles.contribPill,
                            { backgroundColor: colors.incomeSoft, borderColor: colors.border },
                          ]}
                        >
                          <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.income }}>
                            {isContributing ? 'Cancel' : '+ Add GH₵'}
                          </Text>
                        </PressScale>
                        <Pressable
                          onPress={() => void handleDeleteGoal(g.id)}
                          hitSlop={8}
                          accessibilityLabel={`Delete ${g.title} goal`}
                        >
                          <MaterialIcons name="delete-outline" size={20} color={colors.inkSubtle} />
                        </Pressable>
                      </View>
                    </View>

                    {isContributing ? (
                      <View style={styles.inlineContribRow}>
                        <TextInput
                          value={contributionRaw}
                          onChangeText={setContributionRaw}
                          placeholder="Amount in GH₵"
                          placeholderTextColor={colors.inkSubtle}
                          keyboardType="decimal-pad"
                          style={[
                            styles.input,
                            { flex: 1, height: 42, color: colors.ink, borderColor: colors.border, backgroundColor: colors.soft },
                          ]}
                        />
                        <PressScale
                          onPress={() => void handleAddContribution(g.id)}
                          style={[styles.inlineSaveBtn, { backgroundColor: colors.strong }]}
                        >
                          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: '#FFFFFF' }}>Add</Text>
                        </PressScale>
                      </View>
                    ) : null}

                    {idx < goals.length - 1 ? (
                      <View style={[styles.hDivider, { backgroundColor: colors.divider, marginTop: 4 }]} />
                    ) : null}
                  </View>
                );
              })}
            </SurfaceCard>
          )}
        </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, gap: 18 },
  segmentedBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
  },
  segmentedPill: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    borderRadius: 16,
  },
  monthBtn: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: {
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  smallActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  summaryCol: {
    flex: 1,
    gap: 4,
  },
  vDivider: {
    width: 1,
    height: 36,
  },
  hDivider: {
    height: 1,
  },
  metricLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
  },
  metricValue: {
    fontFamily: fonts.bold,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
  },
  netRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  netValue: {
    fontFamily: fonts.bold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  cardSubhead: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
  },
  barHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rankedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  rankedDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  barTitle: {
    fontFamily: fonts.semiBold,
    fontSize: 14,
  },
  barSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  barAmount: {
    fontFamily: fonts.medium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  fieldLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
  },
  chip: {
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  contribPill: {
    height: 28,
    paddingHorizontal: 10,
    borderRadius: 9,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineContribRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  inlineSaveBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
