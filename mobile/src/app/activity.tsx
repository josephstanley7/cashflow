import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, TabFade, PressScale, PrimaryButton, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { SwipeableRow, useToast } from '@/components/ui/MotionPrimitives';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { api, ApiError, type LedgerTransaction } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type FilterKind = 'all' | 'expense' | 'income' | 'transfer';

export default function ActivityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, summary, colors, refresh } = useSession();
  const reduced = useReducedMotion();
  const { showToast } = useToast();

  const [transactions, setTransactions] = useState<LedgerTransaction[]>(summary?.recentTransactions ?? []);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{ tx: LedgerTransaction; mode: 'delete' | 'reverse' } | null>(null);

  const accounts = summary?.accounts ?? [];

  useEffect(() => {
    if (!token) return;
    void api
      .getTransactions(token, filter === 'all' ? undefined : filter)
      .then((r) => {
        setLoadError(null);
        setTransactions(r.transactions);
      })
      .catch(() => setLoadError('Could not load transactions. Pull down to retry.'));
  }, [token, filter, summary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (accountFilter !== 'all' && !t.effects.some((e) => e.accountId === accountFilter)) {
        return false;
      }
      if (!q) return true;
      const amountStr = (t.amountPesewas / 100).toFixed(2);
      const formattedAmt = formatGHS(t.amountPesewas).toLowerCase();
      return (
        (t.note || '').toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        t.effects.some((e) => e.accountName.toLowerCase().includes(q)) ||
        amountStr.includes(q) ||
        formattedAmt.includes(q)
      );
    });
  }, [transactions, search, accountFilter]);

  function confirmDeleteTx(tx: LedgerTransaction) {
    if (busy || !token) return;
    if (tx.reversed) {
      showToast('This transaction has already been reversed', 'info');
      return;
    }
    if (tx.kind === 'reversal' || tx.kind === 'adjustment') {
      showToast('Reversals and adjustments are part of your audit trail and stay in your history', 'info');
      return;
    }
    setPendingAction({ tx, mode: tx.source === 'commitment' ? 'reverse' : 'delete' });
  }

  function actionErrorMessage(e: unknown, mode: 'delete' | 'reverse'): string {
    if (e instanceof ApiError) {
      if (e.code === 'transaction_already_reversed') return 'This payment was already reversed';
      if (e.code === 'transaction_has_reversal') return 'This transaction was reversed, so it must stay in your history';
    }
    return mode === 'reverse' ? 'Could not reverse payment' : 'Could not delete transaction';
  }

  async function runPendingAction() {
    const action = pendingAction;
    if (!action || busy || !token) return;
    setBusy(true);
    try {
      if (action.mode === 'reverse') {
        await api.reverseTransaction(token, action.tx.id, { requestId: newRequestId(), reopenCommitment: true });
      } else {
        await api.deleteTransaction(token, action.tx.id);
      }
      setPendingAction(null);
      await refresh();
      showToast(action.mode === 'reverse' ? 'Payment reversed and reopened' : 'Transaction deleted');
    } catch (e) {
      setPendingAction(null);
      showToast(actionErrorMessage(e, action.mode), 'error');
    } finally {
      setBusy(false);
    }
  }

  if (ready && !token) return <Redirect href="/onboarding" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <TabFade style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refresh();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        <ScreenHeader
          title="Activity"
          subtitle="Confirmed money movements"
          rightAction={
            <PressScale
              onPress={() => router.push('/import')}
              style={[styles.importBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MaterialIcons name="upload-file" size={17} color={colors.ink} />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>Import</Text>
            </PressScale>
          }
        />

        <SurfaceCard style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, height: 46, borderRadius: 13 }}>
          <MaterialIcons name="search" size={20} color={colors.inkSubtle} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search category, note, account, or amount..."
            placeholderTextColor={colors.inkSubtle}
            style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink }}
          />
          {search.length > 0 ? (
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                setSearch('');
              }}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <MaterialIcons name="close" size={18} color={colors.inkSubtle} />
            </Pressable>
          ) : null}
        </SurfaceCard>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(
            [
              ['all', 'All'],
              ['expense', 'Expenses'],
              ['income', 'Income'],
              ['transfer', 'Transfers'],
            ] as const
          ).map(([k, label]) => {
            const active = filter === k;
            return (
              <PressScale
                key={k}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setFilter(k);
                }}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.strong : colors.surface,
                    borderColor: active ? colors.strong : colors.border,
                  },
                ]}
              >
                <Text style={{ fontFamily: active ? fonts.semiBold : fonts.medium, fontSize: 13, color: active ? '#FFFFFF' : colors.inkMuted }}>
                  {label}
                </Text>
              </PressScale>
            );
          })}
        </View>

        {accounts.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <PressScale
              onPress={() => {
                void Haptics.selectionAsync();
                setAccountFilter('all');
              }}
              style={[
                styles.chip,
                {
                  backgroundColor: accountFilter === 'all' ? colors.strong : colors.surface,
                  borderColor: accountFilter === 'all' ? colors.strong : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontFamily: accountFilter === 'all' ? fonts.semiBold : fonts.medium,
                  fontSize: 12,
                  color: accountFilter === 'all' ? '#FFFFFF' : colors.inkMuted,
                }}
              >
                All accounts
              </Text>
            </PressScale>
            {accounts.map((acc) => {
              const active = accountFilter === acc.id;
              return (
                <PressScale
                  key={acc.id}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setAccountFilter(acc.id);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.strong : colors.surface,
                      borderColor: active ? colors.strong : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontFamily: active ? fonts.semiBold : fonts.medium,
                      fontSize: 12,
                      color: active ? '#FFFFFF' : colors.inkMuted,
                    }}
                  >
                    {acc.name}
                  </Text>
                </PressScale>
              );
            })}
          </ScrollView>
        ) : null}

        {loadError ? (
          <View style={[styles.errBanner, { backgroundColor: colors.expenseSoft }]}>
            <MaterialIcons name="error-outline" size={18} color={colors.expense} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{loadError}</Text>
          </View>
        ) : null}

        {filtered.length === 0 ? (
          <SurfaceCard style={{ padding: 22, gap: 12 }}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.infoSoft }]}>
              <MaterialIcons name="receipt-long" size={24} color={colors.info} />
            </View>
            <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>Nothing recorded yet</Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
              Expenses, income, and approved statement imports appear here with full account history.
            </Text>
            <PrimaryButton label="Record your first transaction" icon="add" onPress={() => router.push('/add')} />
          </SurfaceCard>
        ) : (
          <>
            <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkSubtle, paddingHorizontal: 4 }}>
              Swipe right to edit · Swipe left to delete or reverse
            </Text>
            <SurfaceCard>
              {filtered.map((tx, idx) => {
                const isExp = tx.kind === 'expense';
                const isInc = tx.kind === 'income';
                const amtColor = isExp ? colors.expense : isInc ? colors.income : colors.info;
                const amtBg = isExp ? colors.expenseSoft : isInc ? colors.incomeSoft : colors.infoSoft;
                const signed = isExp || (tx.kind === 'reversal' && tx.reversedKind === 'income')
                  ? -tx.amountPesewas : tx.amountPesewas;
                const accountSummary =
                  tx.kind === 'transfer' && tx.effects.length === 2
                    ? `${tx.effects[0].accountName} -> ${tx.effects[1].accountName}`
                    : tx.effects[0]?.accountName || 'Account';

                return (
                  <Animated.View
                    key={tx.id}
                    exiting={reduced ? undefined : FadeOut.duration(160)}
                    layout={reduced ? undefined : LinearTransition.duration(220)}
                  >
                    <SwipeableRow
                      editColor={colors.info}
                      deleteColor={colors.expense}
                      surfaceColor={colors.surface}
                      onEdit={() => router.push(`/transaction/${tx.id}` as never)}
                      onDelete={() => confirmDeleteTx(tx)}
                    >
                      <PressScale onPress={() => router.push(`/transaction/${tx.id}` as never)} style={styles.row}>
                        <View style={[styles.iconBox, { backgroundColor: amtBg }]}>
                          <MaterialIcons
                            name={isExp ? 'arrow-upward' : isInc ? 'arrow-downward' : 'swap-horiz'}
                            size={18}
                            color={amtColor}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.rowTitle, { color: colors.ink }]}>{tx.note || tx.category || tx.kind}</Text>
                          <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                            {accountSummary} · {tx.financialDate.slice(0, 10)}{tx.reversed ? ' · Reversed' : tx.kind === 'reversal' ? ' · Reversal' : ''}
                          </Text>
                        </View>
                        <Text style={[styles.amount, { color: amtColor }]}>
                          {tx.kind === 'transfer' ? formatGHS(tx.amountPesewas) : formatGHS(signed, { signed: true })}
                        </Text>
                      </PressScale>
                    </SwipeableRow>
                    {idx < filtered.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                  </Animated.View>
                );
              })}
            </SurfaceCard>
          </>
        )}
      </ScrollView>
      </TabFade>
      <BottomNav active="activity" />
      <ConfirmDialog
        visible={pendingAction !== null}
        busy={busy}
        icon={pendingAction?.mode === 'reverse' ? 'undo' : 'delete-outline'}
        title={pendingAction?.mode === 'reverse' ? 'Reverse this payment?' : 'Reverse this transaction?'}
        message={
          pendingAction
            ? pendingAction.mode === 'reverse'
              ? `"${pendingAction.tx.note || pendingAction.tx.category || pendingAction.tx.kind}" (${formatGHS(pendingAction.tx.amountPesewas)}) was posted from a scheduled item. Reversing gives the money back to the account and reopens the item so you can confirm it again. Your history stays intact.`
              : `Reverse "${pendingAction.tx.note || pendingAction.tx.category || pendingAction.tx.kind}" (${formatGHS(pendingAction.tx.amountPesewas)})? Your balance updates and the original entry stays in your history.`
            : ''
        }
        confirmLabel={pendingAction?.mode === 'reverse' ? 'Reverse and reopen' : 'Delete'}
        destructive={pendingAction?.mode !== 'reverse'}
        onConfirm={() => void runPendingAction()}
        onCancel={() => setPendingAction(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 112, gap: 14 },
  importBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  iconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  divider: { height: 1 },
  errBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
});
