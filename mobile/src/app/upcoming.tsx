import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, TabFade, PressScale, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { OdometerText, useToast } from '@/components/ui/MotionPrimitives';
import { CommitmentConfirmModal } from '@/components/ui/CommitmentConfirmModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SubscriptionPromptModal } from '@/components/ui/SubscriptionPromptModal';
import { api, type CommitmentItem } from '@/data/api';
import { monthEnd, reservedAmount, reservedItems } from '@/data/estimate';
import { useSession } from '@/data/session';
import { cancelCommitmentReminder } from '@/data/reminders';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type FilterKey = 'all' | 'subscriptions' | 'bills_debts' | 'income';

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export default function UpcomingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, user, summary, colors, refresh } = useSession();
  const reduced = useReducedMotion();
  const { showToast } = useToast();
  const [items, setItems] = useState<CommitmentItem[]>(summary?.pendingCommitments ?? []);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommitmentItem | null>(null);
  const [confirmItemTarget, setConfirmItemTarget] = useState<CommitmentItem | null>(null);
  const [activeSubPrompt, setActiveSubPrompt] = useState<CommitmentItem | null>(null);
  const [subBusyAction, setSubBusyAction] = useState<'paid' | 'later' | 'unpaid' | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [laterExpanded, setLaterExpanded] = useState(false);

  useEffect(() => {
    if (!token) return;
    void api.getCommitments(token).then((r) => setItems(r.commitments.filter((c) => c.status === 'pending'))).catch(() => {});
  }, [token, summary]);

  if (ready && !token) return <Redirect href="/onboarding" />;

  const isOwedToMeDebt = (i: CommitmentItem) =>
    (i.kind === 'debt' && i.debtDirection === 'owed_to_me') ||
    (i.kind === 'expected_income' && (Boolean(i.counterparty) || i.title.toLowerCase().endsWith(' owes me')));

  const subscriptions = items.filter((i) => i.kind === 'subscription');
  const billsAndDebt = items.filter((i) => i.kind === 'bill' || i.kind === 'debt' || isOwedToMeDebt(i));
  const expectedIncome = items.filter((i) => i.kind === 'expected_income' && !isOwedToMeDebt(i));

  const reservedTotal = reservedItems(items, monthEnd()).reduce((acc, item) => acc + reservedAmount(item), 0);
  const expectedTotal = expectedIncome.reduce((acc, i) => acc + i.amountPesewas, 0);

  const accounts = summary?.accounts ?? [];
  const defaultAccountId = accounts[0]?.id;
  const todayIso = new Date().toISOString().slice(0, 10);
  const next7Iso = addDaysIso(todayIso, 7);

  const filterOptions: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: items.length },
    { key: 'subscriptions', label: 'Subscriptions', count: subscriptions.length },
    { key: 'bills_debts', label: 'Bills & Debts', count: billsAndDebt.length },
    { key: 'income', label: 'Income', count: expectedIncome.length },
  ];

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = items
    .filter((item) => {
      if (activeFilter === 'subscriptions' && item.kind !== 'subscription') return false;
      if (activeFilter === 'bills_debts' && item.kind !== 'bill' && item.kind !== 'debt' && !isOwedToMeDebt(item)) return false;
      if (activeFilter === 'income' && (item.kind !== 'expected_income' || isOwedToMeDebt(item))) return false;
      if (!normalizedQuery) return true;
      const haystack = `${item.title} ${item.counterparty ?? ''} ${item.kind} ${item.recurrence}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    })
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));

  const dueNowItems = filteredItems.filter((item) => (item.dueDate || '').slice(0, 10) <= todayIso);
  const next7Items = filteredItems.filter((item) => {
    const due = (item.dueDate || '').slice(0, 10);
    return due > todayIso && due <= next7Iso;
  });
  const laterItems = filteredItems.filter((item) => (item.dueDate || '').slice(0, 10) > next7Iso);
  const laterTotal = laterItems.reduce((acc, item) => acc + item.amountPesewas, 0);
  const showSearch = items.length >= 6;

  async function reloadUpcoming() {
    if (!token) return;
    await refresh();
    const next = await api.getCommitments(token);
    setItems(next.commitments.filter((c) => c.status === 'pending'));
  }

  async function handleConfirmWithAccount(id: string, accountId: string, actualPesewas: number) {
    if (busyId || subBusyAction || !token) return;
    setBusyId(id);
    try {
      await api.confirmCommitment(token, id, { requestId: newRequestId(), accountId, actualPesewas });
    } catch {
      setBusyId(null);
      showToast('Could not confirm item', 'error');
      return;
    }
    setConfirmItemTarget(null);
    try {
      if (user) await cancelCommitmentReminder(user.id, id).catch(() => {});
      await reloadUpcoming();
      showToast('Confirmed and posted to ledger');
    } catch {
      showToast('Confirmed, but could not refresh list', 'info');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubPaid(commitmentId: string, accountId: string) {
    if (busyId || subBusyAction || !token) return;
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
      await reloadUpcoming();
      showToast('Subscription marked paid');
    } catch {
      setActiveSubPrompt(null);
      showToast('Payment recorded, but could not refresh list', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  async function handleSubLater(commitmentId: string) {
    if (busyId || subBusyAction || !token) return;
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
      await reloadUpcoming();
      showToast('We will ask again tomorrow', 'info');
    } catch {
      setActiveSubPrompt(null);
      showToast('Snoozed, but could not refresh list', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  async function handleSubNotPaid(commitmentId: string) {
    if (busyId || subBusyAction || !token) return;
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
      await reloadUpcoming();
      showToast('Skipped this month with no charge', 'info');
    } catch {
      setActiveSubPrompt(null);
      showToast('Skipped, but could not refresh list', 'info');
    } finally {
      setSubBusyAction(null);
    }
  }

  function openEditCommitment(item: CommitmentItem) {
    router.push({
      pathname: '/plan',
      params: {
        editId: item.id,
        kind: item.kind,
        title: item.title,
        amountPesewas: String(item.amountPesewas),
        dueDate: (item.dueDate || '').slice(0, 10),
        recurrence: item.recurrence,
        interestPesewas: String(item.interestPesewas),
        interestMode: item.interestMode ?? '',
        termMonths: String(item.termMonths ?? 3),
        debtDirection: item.debtDirection ?? 'i_owe',
        counterparty: item.counterparty ?? '',
        defaultAccountId: item.defaultAccountId ?? '',
      },
    } as never);
  }

  function confirmDeleteCommitment(item: CommitmentItem) {
    if (!token || busyId || subBusyAction) return;
    setPendingDelete(item);
  }

  async function runDeleteCommitment() {
    const item = pendingDelete;
    if (!item || !token || busyId) return;
    setBusyId(item.id);
    try {
      await api.dismissCommitment(token, item.id);
      if (user) await cancelCommitmentReminder(user.id, item.id).catch(() => {});
      setPendingDelete(null);
      await reloadUpcoming();
      showToast('Deleted commitment', 'info');
    } catch {
      setPendingDelete(null);
      showToast('Could not delete commitment', 'error');
    } finally {
      setBusyId(null);
    }
  }

  function formatDueMonthLabel(isoDate: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return 'Later';
    const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    return d.toLocaleDateString('en-GB', { month: 'long' });
  }

  function renderCommitmentRow(item: CommitmentItem, idx: number, total: number) {
    const due = (item.dueDate || '').slice(0, 10);
    const isDue = due <= todayIso;

    if (item.kind === 'subscription') {
      const isSnoozed = Boolean(item.snoozedUntil && item.snoozedUntil.slice(0, 10) > todayIso);
      return (
        <Animated.View
          key={item.id}
          exiting={reduced ? undefined : FadeOut.duration(160)}
          layout={reduced ? undefined : LinearTransition.duration(220)}
        >
          <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: colors.infoSoft }]}>
              <MaterialIcons name="repeat" size={19} color={colors.info} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.rowSub, { color: isDue ? colors.expense : colors.inkMuted }]}>
                {isSnoozed
                  ? `Ask again ${item.snoozedUntil?.slice(0, 10)}`
                  : isDue
                    ? `Due ${due} · Needs check-in`
                    : `Renews ${due} · Monthly`}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={[styles.amount, { color: colors.info }]}>{formatGHS(item.amountPesewas)}</Text>
              {isDue ? (
                <PressScale
                  disabled={Boolean(busyId || subBusyAction)}
                  onPress={() => setActiveSubPrompt(item)}
                  haptic
                  style={[styles.confirmChip, { backgroundColor: colors.infoSoft }]}
                >
                  <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.info }}>
                    Confirm
                  </Text>
                </PressScale>
              ) : (
                <View style={[styles.confirmChip, { backgroundColor: colors.soft }]}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: colors.inkMuted }}>
                    {formatDueMonthLabel(due)}
                  </Text>
                </View>
              )}
            </View>
            <View style={styles.rowActions}>
              <PressScale
                onPress={() => openEditCommitment(item)}
                accessibilityLabel={`Edit ${item.title}`}
                style={[styles.iconActionBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="edit" size={14} color={colors.inkMuted} />
              </PressScale>
              <PressScale
                onPress={() => confirmDeleteCommitment(item)}
                accessibilityLabel={`Delete ${item.title}`}
                style={[styles.iconActionBtn, { backgroundColor: colors.expenseSoft }]}
              >
                <MaterialIcons name="delete-outline" size={14} color={colors.expense} />
              </PressScale>
            </View>
          </View>
          {idx < total - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
        </Animated.View>
      );
    }

    if (item.kind === 'expected_income') {
      return (
        <Animated.View
          key={item.id}
          exiting={reduced ? undefined : FadeOut.duration(160)}
          layout={reduced ? undefined : LinearTransition.duration(220)}
        >
          <View style={styles.row}>
            <View style={[styles.iconBox, { backgroundColor: colors.incomeSoft }]}>
              <MaterialIcons name="schedule" size={19} color={colors.income} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={[styles.rowSub, { color: isDue ? colors.goldText : colors.inkMuted }]}>
                Expected {due} · Not yet counted
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={[styles.amount, { color: colors.income }]}>{formatGHS(item.amountPesewas, { signed: true })}</Text>
              <PressScale
                disabled={Boolean(busyId || subBusyAction) || !defaultAccountId}
                onPress={() => setConfirmItemTarget(item)}
                haptic
                style={[styles.confirmChip, { backgroundColor: colors.incomeSoft }]}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.income }}>
                  {busyId === item.id ? 'Posting...' : 'Confirm receipt'}
                </Text>
              </PressScale>
            </View>
          </View>
          {idx < total - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
        </Animated.View>
      );
    }

    const isDebt = item.kind === 'debt';
    const accent = isDebt ? colors.debt : colors.goldText;
    const bg = isDebt ? colors.debtSoft : colors.goldSoft;
    return (
      <Animated.View
        key={item.id}
        exiting={reduced ? undefined : FadeOut.duration(160)}
        layout={reduced ? undefined : LinearTransition.duration(220)}
      >
        <View style={styles.row}>
          <View style={[styles.iconBox, { backgroundColor: bg }]}>
            <MaterialIcons name={isDebt ? 'handshake' : 'event-note'} size={19} color={accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[styles.rowSub, { color: isDue ? colors.expense : colors.inkMuted }]}>
              {isDebt ? 'Flexible repayment' : `Due ${due} · ${item.recurrence}`}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 6 }}>
            <Text style={[styles.amount, { color: accent }]}>{formatGHS(reservedAmount(item))}</Text>
            {isDue || isDebt ? (
              <PressScale
                disabled={Boolean(busyId || subBusyAction) || !defaultAccountId}
                onPress={() => setConfirmItemTarget(item)}
                haptic
                style={[styles.confirmChip, { backgroundColor: bg }]}
              >
                <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: accent }}>
                  {busyId === item.id ? 'Posting...' : item.debtDirection === 'owed_to_me' ? 'Record repayment' : 'Mark paid'}
                </Text>
              </PressScale>
            ) : (
              <View style={[styles.confirmChip, { backgroundColor: colors.soft }]}>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: colors.inkMuted }}>
                  {formatDueMonthLabel(due)}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.rowActions}>
            <PressScale
              onPress={() => openEditCommitment(item)}
              accessibilityLabel={`Edit ${item.title}`}
              style={[styles.iconActionBtn, { backgroundColor: colors.soft }]}
            >
              <MaterialIcons name="edit" size={14} color={colors.inkMuted} />
            </PressScale>
            <PressScale
              onPress={() => confirmDeleteCommitment(item)}
              accessibilityLabel={`Delete ${item.title}`}
              style={[styles.iconActionBtn, { backgroundColor: colors.expenseSoft }]}
            >
              <MaterialIcons name="delete-outline" size={14} color={colors.expense} />
            </PressScale>
          </View>
        </View>
        {idx < total - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
      </Animated.View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <TabFade style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await reloadUpcoming();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        <ScreenHeader
          title="Upcoming"
          subtitle="Bills, debt, and expected money"
          rightAction={
            <PressScale onPress={() => router.push('/plan')} style={[styles.planBtn, { backgroundColor: colors.strong }]}>
              <MaterialIcons name="add" size={18} color="#FFFFFF" />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: '#FFFFFF' }}>Plan</Text>
            </PressScale>
          }
        />

        <View style={[styles.reservedBanner, { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.goldText }}>Reserved this month</Text>
            <MaterialIcons name="lock-clock" size={18} color={colors.goldText} />
          </View>
          <OdometerText
            value={formatGHS(reservedTotal)}
            style={{ fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.goldText, flex: 1 }}>
              Stays set aside past due date until you confirm payment.
            </Text>
            {expectedTotal > 0 ? (
              <View style={[styles.expectedBadge, { backgroundColor: colors.incomeSoft }]}>
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: colors.income }}>
                  Expected {formatGHS(expectedTotal, { signed: true })}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
          style={{ marginHorizontal: -20 }}
        >
          {filterOptions.map((opt) => {
            const active = activeFilter === opt.key;
            return (
              <PressScale
                key={opt.key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setActiveFilter(opt.key);
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: active ? colors.strong : colors.surface,
                    borderColor: active ? colors.strong : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontFamily: active ? fonts.bold : fonts.semiBold,
                    fontSize: 13,
                    color: active ? '#FFFFFF' : colors.inkMuted,
                  }}
                >
                  {opt.label} ({opt.count})
                </Text>
              </PressScale>
            );
          })}
        </ScrollView>

        {showSearch ? (
          <View style={[styles.searchBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <MaterialIcons name="search" size={18} color={colors.inkSubtle} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search bills, subscriptions, income..."
              placeholderTextColor={colors.inkSubtle}
              style={[styles.searchInput, { color: colors.ink }]}
              returnKeyType="search"
              autoCorrect={false}
            />
            {searchQuery.length > 0 ? (
              <PressScale
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSearchQuery('');
                }}
                style={[styles.clearBtn, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="close" size={14} color={colors.inkMuted} />
              </PressScale>
            ) : null}
          </View>
        ) : null}

        {items.length === 0 ? (
          <SurfaceCard style={{ padding: 20, gap: 8 }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
              Nothing upcoming yet
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
              Tap Plan to schedule bills, monthly subscriptions, debt repayments, or expected income.
            </Text>
          </SurfaceCard>
        ) : filteredItems.length === 0 ? (
          <SurfaceCard style={{ padding: 20, gap: 10 }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
              No matching commitments
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>
              Try another filter or clear your search to see all {items.length} pending items.
            </Text>
            <PressScale
              onPress={() => {
                void Haptics.selectionAsync();
                setActiveFilter('all');
                setSearchQuery('');
              }}
              style={[styles.resetBtn, { backgroundColor: colors.soft }]}
            >
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>Show all items</Text>
            </PressScale>
          </SurfaceCard>
        ) : (
          <>
            {dueNowItems.length > 0 ? (
              <View style={{ gap: 10 }}>
                <View style={styles.bucketHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>Due now &amp; Overdue</Text>
                  <View style={[styles.bucketBadge, { backgroundColor: colors.expenseSoft }]}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.expense }}>
                      {dueNowItems.length} due
                    </Text>
                  </View>
                </View>
                <SurfaceCard>
                  {dueNowItems.map((item, idx) => renderCommitmentRow(item, idx, dueNowItems.length))}
                </SurfaceCard>
              </View>
            ) : null}

            {next7Items.length > 0 ? (
              <View style={{ gap: 10 }}>
                <View style={styles.bucketHeader}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>Next 7 days</Text>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.inkMuted }}>
                    {next7Items.length} {next7Items.length === 1 ? 'item' : 'items'}
                  </Text>
                </View>
                <SurfaceCard>
                  {next7Items.map((item, idx) => renderCommitmentRow(item, idx, next7Items.length))}
                </SurfaceCard>
              </View>
            ) : null}

            {laterItems.length > 0 ? (
              <View style={{ gap: 10 }}>
                <PressScale
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setLaterExpanded((prev) => !prev);
                  }}
                  style={[styles.laterHeader, { backgroundColor: colors.surface, borderColor: colors.border }]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.sectionTitle, { color: colors.ink }]}>
                      Later · {laterItems.length} {laterItems.length === 1 ? 'item' : 'items'} · {formatGHS(laterTotal)}
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                      {laterExpanded ? 'Tap to collapse' : 'More than 7 days away · Tap to expand'}
                    </Text>
                  </View>
                  <MaterialIcons
                    name={laterExpanded ? 'expand-less' : 'expand-more'}
                    size={22}
                    color={colors.inkMuted}
                  />
                </PressScale>
                {laterExpanded ? (
                  <SurfaceCard>
                    {laterItems.map((item, idx) => renderCommitmentRow(item, idx, laterItems.length))}
                  </SurfaceCard>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      <CommitmentConfirmModal
        commitment={confirmItemTarget}
        accounts={accounts}
        busy={Boolean(busyId)}
        onConfirm={(cid, accId, pesewas) => void handleConfirmWithAccount(cid, accId, pesewas)}
        onClose={() => setConfirmItemTarget(null)}
      />
      <SubscriptionPromptModal
        commitment={activeSubPrompt}
        accounts={accounts}
        busyAction={subBusyAction}
        onClose={() => setActiveSubPrompt(null)}
        onPaid={handleSubPaid}
        onAskLater={handleSubLater}
        onNotPaid={handleSubNotPaid}
      />
      </TabFade>
      <BottomNav active="upcoming" />
      <ConfirmDialog
        visible={pendingDelete !== null}
        busy={busyId !== null}
        title="Delete commitment?"
        message={pendingDelete ? `Remove "${pendingDelete.title}" from Upcoming? Any reminder for it is cancelled.` : ''}
        confirmLabel="Delete"
        onConfirm={() => void runDeleteCommitment()}
        onCancel={() => setPendingDelete(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 112, gap: 16 },
  planBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 12 },
  reservedBanner: { padding: 18, borderRadius: 18, borderWidth: 1, gap: 6 },
  expectedBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  filterRow: { paddingHorizontal: 20, gap: 8 },
  filterPill: { paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  searchInput: { flex: 1, fontFamily: fonts.regular, fontSize: 14, paddingVertical: 0 },
  clearBtn: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resetBtn: { alignSelf: 'flex-start', paddingHorizontal: 14, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  bucketHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  bucketBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  laterHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14, borderRadius: 16, borderWidth: 1 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  iconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  rowActions: { flexDirection: 'column', alignItems: 'center', gap: 6 },
  iconActionBtn: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  confirmChip: { height: 26, paddingHorizontal: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1 },
});
