import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, TabFade, PressScale, PrimaryButton, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { OdometerText, useToast } from '@/components/ui/MotionPrimitives';
import { CommitmentConfirmModal } from '@/components/ui/CommitmentConfirmModal';
import { BudgetsArt, CategoriesArt, GoalsArt, InsightsArt } from '@/components/ui/MoneyToolIcons';
import { SubscriptionPromptModal } from '@/components/ui/SubscriptionPromptModal';
import { api, type CommitmentItem } from '@/data/api';
import { getBudgets, getGoals, getOnboardingCheckpoint, type CategoryBudget, type SavingsGoal } from '@/data/cache';
import { useSession } from '@/data/session';
import { cancelCommitmentReminder } from '@/data/reminders';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, user, summary, estimatePreference, isOffline, lastSyncedAt, colors, refresh } = useSession();
  const reduced = useReducedMotion();
  const { showToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmCommitmentItem, setConfirmCommitmentItem] = useState<CommitmentItem | null>(null);
  const [activeSubPrompt, setActiveSubPrompt] = useState<CommitmentItem | null>(null);
  const [dismissedPromptIds, setDismissedPromptIds] = useState<string[]>([]);
  const [subBusyAction, setSubBusyAction] = useState<'paid' | 'later' | 'unpaid' | null>(null);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);

  const loadTools = useCallback(async () => {
    const [loadedBudgets, loadedGoals] = await Promise.all([
      getBudgets(user?.id),
      getGoals(user?.id),
    ]);
    setBudgets(loadedBudgets);
    setGoals(loadedGoals);
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      void loadTools();
    }, [loadTools])
  );

  useEffect(() => {
    if (!ready || !token || !user) return;
    let cancelled = false;
    void getOnboardingCheckpoint(user.id).then((checkpoint) => {
      if (cancelled || !checkpoint) return;
      router.replace({ pathname: '/onboarding', params: { resume: checkpoint } } as never);
    });
    return () => {
      cancelled = true;
    };
  }, [ready, token, user, router]);

  if (ready && !token) {
    return <Redirect href="/onboarding" />;
  }

  const totalSavedPesewas = goals.reduce((sum, g) => sum + g.savedPesewas, 0);

  const accounts = summary?.accounts ?? [];
  const pending = summary?.pendingCommitments ?? [];
  const recent = summary?.recentTransactions ?? [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const duePending = pending.filter((item) => (item.kind === 'debt' && item.recurrence === 'flexible') || (item.dueDate || '').slice(0, 10) <= todayIso);
  const dueSubscription =
    duePending.find(
      (item) =>
        item.kind === 'subscription' &&
        item.status === 'pending' &&
        (!item.snoozedUntil || item.snoozedUntil.slice(0, 10) <= todayIso)
    ) ?? null;
  const actionablePending = duePending.filter((item) => {
    if (item.kind === 'subscription' && item.status === 'pending') {
      return Boolean(item.snoozedUntil && item.snoozedUntil.slice(0, 10) > todayIso);
    }
    return !item.snoozedUntil || item.snoozedUntil.slice(0, 10) <= todayIso;
  });
  const promptCommitment =
    activeSubPrompt ?? (dueSubscription && !dismissedPromptIds.includes(dueSubscription.id) ? dueSubscription : null);

  async function onRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([refresh(), loadTools()]);
    } finally {
      setRefreshing(false);
    }
  }

  async function handleConfirmWithAccount(commitmentId: string, accountId: string, actualPesewas: number) {
    if (confirmingId || subBusyAction || !token) return;
    setConfirmingId(commitmentId);
    try {
      await api.confirmCommitment(token, commitmentId, {
        requestId: newRequestId(),
        accountId,
        actualPesewas,
      });
    } catch {
      setConfirmingId(null);
      showToast('Could not confirm item', 'error');
      return;
    }
    setConfirmCommitmentItem(null);
    try {
      if (user) await cancelCommitmentReminder(user.id, commitmentId).catch(() => {});
      await refresh();
      showToast('Confirmed and posted to ledger');
    } catch {
      showToast('Confirmed, but could not refresh summary', 'info');
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleSubPaid(commitmentId: string, accountId: string) {
    if (confirmingId || subBusyAction || !token) return;
    setSubBusyAction('paid');
    try {
      await api.confirmCommitment(token, commitmentId, { requestId: newRequestId(), accountId });
    } catch {
      setSubBusyAction(null);
      showToast('Could not record payment', 'error');
      return;
    }
    try {
      if (user) await cancelCommitmentReminder(user.id, commitmentId).catch(() => {});
      setActiveSubPrompt(null);
      await refresh();
      showToast('Subscription marked paid');
    } catch {
      setActiveSubPrompt(null);
      showToast('Payment recorded, but could not refresh summary', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  async function handleSubLater(commitmentId: string) {
    if (confirmingId || subBusyAction || !token) return;
    setSubBusyAction('later');
    try {
      await api.snoozeCommitment(token, commitmentId, 1);
    } catch {
      setSubBusyAction(null);
      showToast('Could not snooze reminder', 'error');
      return;
    }
    try {
      setActiveSubPrompt(null);
      await refresh();
      showToast('We will ask again tomorrow', 'info');
    } catch {
      setActiveSubPrompt(null);
      showToast('Snoozed, but could not refresh summary', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  async function handleSubNotPaid(commitmentId: string) {
    if (confirmingId || subBusyAction || !token) return;
    setSubBusyAction('unpaid');
    try {
      await api.markCommitmentUnpaid(token, commitmentId, { requestId: newRequestId() });
    } catch {
      setSubBusyAction(null);
      showToast('Could not update subscription', 'error');
      return;
    }
    try {
      if (user) await cancelCommitmentReminder(user.id, commitmentId).catch(() => {});
      setActiveSubPrompt(null);
      await refresh();
      showToast('Skipped this month with no charge', 'info');
    } catch {
      setActiveSubPrompt(null);
      showToast('Skipped, but could not refresh summary', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <TabFade style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.ink} />}
      >
        <ScreenHeader
          title="Today"
          subtitle={todayLabel}
          rightAction={
            <PressScale
              onPress={() => router.push('/upcoming')}
              accessibilityLabel="Notifications and upcoming"
              style={[styles.bellBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MaterialIcons name="notifications" size={21} color={colors.ink} />
            </PressScale>
          }
        />

        {isOffline ? (
          <View style={[styles.offlineBanner, { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder }]}>
            <MaterialIcons name="wifi-off" size={18} color={colors.goldText} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: colors.goldText }}>Offline mode</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.goldText }}>
                Showing cached balances{lastSyncedAt ? ` · synced ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.
              </Text>
            </View>
          </View>
        ) : null}

        {accounts.length === 0 ? (
          <SurfaceCard style={{ padding: 22, gap: 14 }}>
            <View style={[styles.iconSquare, { backgroundColor: colors.incomeSoft }]}>
              <MaterialIcons name="account-balance-wallet" size={24} color={colors.income} />
            </View>
            <Text style={{ fontFamily: fonts.display, fontSize: 28, color: colors.ink }}>Add your first account</Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.inkMuted }}>
              Start with what you currently have in MTN MoMo, bank, cash, or Susu. You can add more anytime.
            </Text>
            <PrimaryButton label="Add an account" icon="add" onPress={() => router.push('/onboarding')} />
          </SurfaceCard>
        ) : (
          <>
            <View style={[styles.heroCard, { backgroundColor: colors.strongTop }]}>
              <View style={styles.heroTop}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: '#C4D6CA' }}>Available to spend</Text>
                <PressScale
                  onPress={() => router.push('/estimate')}
                  style={[styles.periodPill, { backgroundColor: 'rgba(255,255,255,0.12)' }]}
                >
                  <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: '#F5F2E8' }}>{estimatePreference.through && estimatePreference.through >= todayIso ? `Through ${estimatePreference.through}` : 'This month'}</Text>
                  <MaterialIcons name="keyboard-arrow-down" size={16} color="#F5F2E8" />
                </PressScale>
              </View>

              <OdometerText value={formatGHS(summary?.availablePesewas ?? 0)} style={styles.heroAmount} />
              <View style={styles.heroDivider} />

              <View style={styles.heroFooter}>
                <View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: '#B8C9BA' }}>Confirmed total</Text>
                  <OdometerText value={formatGHS(summary?.confirmedPesewas ?? 0)} style={{ ...styles.heroSubVal, color: '#FFFFFF' }} />
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: '#B8C9BA' }}>Reserved obligations</Text>
                  <OdometerText value={formatGHS(summary?.reservedPesewas ?? 0)} style={{ ...styles.heroSubVal, color: '#E3B963' }} />
                </View>
                <PressScale
                  onPress={() => router.push('/estimate')}
                  style={[styles.detailsPill, { backgroundColor: 'rgba(255,255,255,0.10)' }]}
                >
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: '#F5F2E8' }}>Details</Text>
                  <MaterialIcons name="chevron-right" size={16} color="#F5F2E8" />
                </PressScale>
              </View>
            </View>

            <View style={styles.quickRow}>
              {(
                [
                  ['Expense', 'expense', 'arrow-upward', colors.expenseSoft, colors.expense],
                  ['Income', 'income', 'arrow-downward', colors.incomeSoft, colors.income],
                  ['Transfer', 'transfer', 'swap-horiz', colors.infoSoft, colors.info],
                ] as const
              ).map(([label, kind, icon, bg, fg]) => (
                <PressScale
                  key={kind}
                  onPress={() => router.push({ pathname: '/add', params: { kind } })}
                  style={[styles.quickBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={[styles.quickBadge, { backgroundColor: bg }]}>
                    <MaterialIcons name={icon} size={16} color={fg} />
                  </View>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.ink }}>{label}</Text>
                </PressScale>
              ))}
            </View>

            <View style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.ink }]}>Money tools</Text>
              <View style={styles.toolsGrid}>
                {(
                  [
                    [
                      {
                        key: 'insights',
                        title: 'Insights',
                        subtitle: 'Monthly cashflow & trends',
                        cardBg: '#103B2C',
                        cardBorder: 'rgba(167, 243, 208, 0.18)',
                        art: <InsightsArt size={54} />,
                        onPress: () => router.push({ pathname: '/insights', params: { tab: 'overview' } } as never),
                      },
                      {
                        key: 'budgets',
                        title: 'Budgets',
                        subtitle:
                          budgets.length > 0
                            ? `${budgets.length} limit${budgets.length === 1 ? '' : 's'} active`
                            : 'Set monthly limits',
                        cardBg: '#5B401B',
                        cardBorder: 'rgba(254, 240, 138, 0.20)',
                        art: <BudgetsArt size={54} />,
                        onPress: () => router.push({ pathname: '/insights', params: { tab: 'budgets' } } as never),
                      },
                    ],
                    [
                      {
                        key: 'goals',
                        title: 'Savings goals',
                        subtitle:
                          goals.length > 0
                            ? `${goals.length} goal${goals.length === 1 ? '' : 's'} · ${formatGHS(totalSavedPesewas)}`
                            : 'Track your targets',
                        cardBg: '#124839',
                        cardBorder: 'rgba(167, 243, 208, 0.20)',
                        art: <GoalsArt size={54} />,
                        onPress: () => router.push({ pathname: '/insights', params: { tab: 'goals' } } as never),
                      },
                      {
                        key: 'categories',
                        title: 'Categories',
                        subtitle: 'Expense & income tags',
                        cardBg: '#193747',
                        cardBorder: 'rgba(186, 230, 253, 0.18)',
                        art: <CategoriesArt size={54} />,
                        onPress: () => router.push('/categories' as never),
                      },
                    ],
                  ] as const
                ).map((row, rowIdx) => (
                  <View key={rowIdx} style={styles.toolsRow}>
                    {row.map((tool) => (
                      <View key={tool.key} style={{ flex: 1 }}>
                        <PressScale
                          onPress={() => {
                            void Haptics.selectionAsync();
                            tool.onPress();
                          }}
                          style={[styles.toolCard, { backgroundColor: tool.cardBg, borderColor: tool.cardBorder }]}
                        >
                          <View style={styles.toolTextBlock}>
                            <Text style={styles.toolTitle} numberOfLines={1}>
                              {tool.title}
                            </Text>
                            <Text style={styles.toolSub} numberOfLines={1}>
                              {tool.subtitle}
                            </Text>
                          </View>
                          <View style={styles.toolArtRow} pointerEvents="none">
                            {tool.art}
                          </View>
                        </PressScale>
                      </View>
                    ))}
                  </View>
                ))}
              </View>
            </View>

            {actionablePending.length > 0 ? (
              <View style={{ gap: 10 }}>
                <View style={styles.sectionHead}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>Needs confirmation</Text>
                  <Pressable onPress={() => router.push('/upcoming')} hitSlop={8}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.goldText }}>See all</Text>
                  </Pressable>
                </View>
                <SurfaceCard>
                  {actionablePending.slice(0, 3).map((item, idx) => {
                    const isInc = item.kind === 'expected_income';
                    const isSub = item.kind === 'subscription';
                    const iconBg = isInc ? colors.incomeSoft : isSub ? colors.infoSoft : colors.goldSoft;
                    const iconColor = isInc ? colors.income : isSub ? colors.info : colors.goldText;
                    return (
                      <Animated.View
                        key={item.id}
                        exiting={reduced ? undefined : FadeOut.duration(160)}
                        layout={reduced ? undefined : LinearTransition.duration(220)}
                      >
                        <View style={styles.row}>
                          <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
                            <MaterialIcons
                              name={isInc ? 'account-balance' : isSub ? 'repeat' : 'event-note'}
                              size={19}
                              color={iconColor}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: colors.ink }]}>{item.title}</Text>
                            <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                              Due {(item.dueDate || '').slice(0, 10)} · {formatGHS(item.amountPesewas)}
                            </Text>
                          </View>
                          <PressScale
                            disabled={Boolean(confirmingId || subBusyAction) || (!isSub && !accounts[0])}
                            onPress={() => (isSub ? setActiveSubPrompt(item) : setConfirmCommitmentItem(item))}
                            haptic
                            style={[
                              styles.confirmPill,
                              {
                                backgroundColor: isInc ? colors.soft : isSub ? colors.infoSoft : colors.goldSoft,
                                borderColor: isInc ? colors.border : isSub ? colors.info : colors.goldBorder,
                              },
                            ]}
                          >
                            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: isInc ? colors.ink : isSub ? colors.info : colors.goldText }}>
                              {confirmingId === item.id ? '...' : isInc ? 'Confirm' : isSub ? 'Review' : 'Mark paid'}
                            </Text>
                          </PressScale>
                        </View>
                        {idx < Math.min(actionablePending.length, 3) - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                      </Animated.View>
                    );
                  })}
                </SurfaceCard>
              </View>
            ) : null}

            <View style={{ gap: 10 }}>
              <View style={styles.sectionHead}>
                <Text style={[styles.sectionTitle, { color: colors.ink }]}>Recent activity</Text>
                <Pressable onPress={() => router.push('/activity')} hitSlop={8}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.goldText }}>All activity</Text>
                </Pressable>
              </View>
              {recent.length === 0 ? (
                <SurfaceCard style={{ padding: 18 }}>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
                    No transactions posted yet. Tap Expense, Income, or Transfer above to record one.
                  </Text>
                </SurfaceCard>
              ) : (
                <SurfaceCard>
                  {recent.slice(0, 4).map((tx, idx) => {
                    const isExp = tx.kind === 'expense';
                    const isInc = tx.kind === 'income';
                    const amtColor = isExp ? colors.expense : isInc ? colors.income : colors.info;
                    const amtBg = isExp ? colors.expenseSoft : isInc ? colors.incomeSoft : colors.infoSoft;
                    const signed = isExp ? -tx.amountPesewas : tx.amountPesewas;
                    return (
                      <View key={tx.id}>
                        <PressScale onPress={() => router.push(`/transaction/${tx.id}` as never)} style={styles.row}>
                          <View style={[styles.rowIcon, { backgroundColor: amtBg }]}>
                            <MaterialIcons
                              name={isExp ? 'arrow-upward' : isInc ? 'arrow-downward' : 'swap-horiz'}
                              size={18}
                              color={amtColor}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: colors.ink }]}>{tx.note || tx.category || tx.kind}</Text>
                            <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                              {tx.effects[0]?.accountName || 'Account'} · {tx.financialDate.slice(0, 10)}
                            </Text>
                          </View>
                          <Text style={[styles.amountVal, { color: amtColor }]}>
                            {tx.kind === 'transfer' ? formatGHS(tx.amountPesewas) : formatGHS(signed, { signed: true })}
                          </Text>
                        </PressScale>
                        {idx < Math.min(recent.length, 4) - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                      </View>
                    );
                  })}
                </SurfaceCard>
              )}
            </View>
          </>
        )}
      </ScrollView>
      <CommitmentConfirmModal
        commitment={confirmCommitmentItem}
        accounts={accounts}
        busy={Boolean(confirmingId)}
        onConfirm={(cid, accId, pesewas) => void handleConfirmWithAccount(cid, accId, pesewas)}
        onClose={() => setConfirmCommitmentItem(null)}
      />
      <SubscriptionPromptModal
        commitment={promptCommitment}
        accounts={accounts}
        busyAction={subBusyAction}
        onClose={() => {
          if (promptCommitment) {
            setDismissedPromptIds((prev) => (prev.includes(promptCommitment.id) ? prev : [...prev, promptCommitment.id]));
          }
          setActiveSubPrompt(null);
        }}
        onPaid={handleSubPaid}
        onAskLater={handleSubLater}
        onNotPaid={handleSubNotPaid}
      />
      </TabFade>
      <BottomNav active="today" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 112, gap: 18 },
  bellBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  offlineBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, borderWidth: 1 },
  iconSquare: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  heroCard: { borderRadius: 22, padding: 20, gap: 14 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  periodPill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 28, paddingHorizontal: 10, borderRadius: 14 },
  heroAmount: { fontFamily: fonts.display, fontSize: 40, color: '#FFFFFF', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  heroDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.16)' },
  heroFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroSubVal: { fontFamily: fonts.bold, fontSize: 15, marginTop: 2, fontVariant: ['tabular-nums'] },
  detailsPill: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 10, borderRadius: 10 },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: { flex: 1, height: 54, borderRadius: 15, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 8 },
  quickBadge: { width: 28, height: 28, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  toolsGrid: { gap: 10, width: '100%' },
  toolsRow: { flexDirection: 'row', gap: 10, width: '100%' },
  toolCard: {
    width: '100%',
    minHeight: 132,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  toolTextBlock: { gap: 3 },
  toolArtRow: { alignItems: 'flex-end', marginTop: 6 },
  toolTitle: { fontFamily: fonts.bold, fontSize: 15.5, letterSpacing: -0.2, color: '#FFFFFF' },
  toolSub: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.78)', fontVariant: ['tabular-nums'] },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  rowIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  confirmPill: { height: 32, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  amountVal: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  divider: { height: 1 },
});
