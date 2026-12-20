import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, PressScale, PrimaryButton, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api } from '@/data/api';
import { useSession } from '@/data/session';
import { cancelCommitmentReminder } from '@/data/reminders';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

export default function TodayScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, user, summary, isOffline, lastSyncedAt, colors, refresh } = useSession();
  const [refreshing, setRefreshing] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  if (ready && !token) {
    return <Redirect href="/onboarding" />;
  }

  const accounts = summary?.accounts ?? [];
  const pending = summary?.pendingCommitments ?? [];
  const recent = summary?.recentTransactions ?? [];

  async function onRefresh() {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }

  async function handleQuickConfirm(commitmentId: string) {
    if (!token || !accounts[0]) return;
    setConfirmingId(commitmentId);
    try {
      await api.confirmCommitment(token, commitmentId, {
        requestId: newRequestId(),
        accountId: accounts[0].id,
      });
      if (user) await cancelCommitmentReminder(user.id, commitmentId).catch(() => {});
      await refresh();
    } finally {
      setConfirmingId(null);
    }
  }

  const todayLabel = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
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
                  <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: '#F5F2E8' }}>This month</Text>
                  <MaterialIcons name="keyboard-arrow-down" size={16} color="#F5F2E8" />
                </PressScale>
              </View>

              <Text style={styles.heroAmount}>{formatGHS(summary?.availablePesewas ?? 0)}</Text>
              <View style={styles.heroDivider} />

              <View style={styles.heroFooter}>
                <View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: '#B8C9BA' }}>Confirmed total</Text>
                  <Text style={[styles.heroSubVal, { color: '#FFFFFF' }]}>{formatGHS(summary?.confirmedPesewas ?? 0)}</Text>
                </View>
                <View>
                  <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: '#B8C9BA' }}>Reserved bills</Text>
                  <Text style={[styles.heroSubVal, { color: '#E3B963' }]}>{formatGHS(summary?.reservedPesewas ?? 0)}</Text>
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

            {pending.length > 0 ? (
              <View style={{ gap: 10 }}>
                <View style={styles.sectionHead}>
                  <Text style={[styles.sectionTitle, { color: colors.ink }]}>Needs confirmation</Text>
                  <Pressable onPress={() => router.push('/upcoming')} hitSlop={8}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.goldText }}>See all</Text>
                  </Pressable>
                </View>
                <SurfaceCard>
                  {pending.slice(0, 3).map((item, idx) => {
                    const isInc = item.kind === 'expected_income';
                    return (
                      <View key={item.id}>
                        <View style={styles.row}>
                          <View style={[styles.rowIcon, { backgroundColor: isInc ? colors.incomeSoft : colors.goldSoft }]}>
                            <MaterialIcons
                              name={isInc ? 'account-balance' : 'event-note'}
                              size={19}
                              color={isInc ? colors.income : colors.goldText}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.rowTitle, { color: colors.ink }]}>{item.title}</Text>
                            <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                              Due {(item.dueDate || '').slice(0, 10)} · {formatGHS(item.amountPesewas)}
                            </Text>
                          </View>
                          <PressScale
                            disabled={confirmingId === item.id}
                            onPress={() => handleQuickConfirm(item.id)}
                            haptic
                            style={[
                              styles.confirmPill,
                              {
                                backgroundColor: isInc ? colors.soft : colors.goldSoft,
                                borderColor: isInc ? colors.border : colors.goldBorder,
                              },
                            ]}
                          >
                            <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: isInc ? colors.ink : colors.goldText }}>
                              {confirmingId === item.id ? '...' : isInc ? 'Confirm' : 'Mark paid'}
                            </Text>
                          </PressScale>
                        </View>
                        {idx < Math.min(pending.length, 3) - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                      </View>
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
      <BottomNav active="today" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 18 },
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
