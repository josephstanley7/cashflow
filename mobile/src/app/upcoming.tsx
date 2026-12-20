import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, PressScale, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, type CommitmentItem } from '@/data/api';
import { useSession } from '@/data/session';
import { cancelCommitmentReminder } from '@/data/reminders';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

export default function UpcomingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, user, summary, colors, refresh } = useSession();
  const [items, setItems] = useState<CommitmentItem[]>(summary?.pendingCommitments ?? []);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void api.getCommitments(token).then((r) => setItems(r.commitments.filter((c) => c.status === 'pending'))).catch(() => {});
  }, [token, summary]);

  if (ready && !token) return <Redirect href="/onboarding" />;

  const billsAndDebt = items.filter((i) => i.kind === 'bill' || i.kind === 'debt');
  const expectedIncome = items.filter((i) => i.kind === 'expected_income');
  const reservedTotal = billsAndDebt.reduce((acc, i) => acc + i.amountPesewas, 0);
  const defaultAccountId = summary?.accounts[0]?.id;

  async function confirmItem(id: string) {
    if (!token || !defaultAccountId) return;
    setBusyId(id);
    try {
      await api.confirmCommitment(token, id, { requestId: newRequestId(), accountId: defaultAccountId });
      if (user) await cancelCommitmentReminder(user.id, id).catch(() => {});
      await refresh();
      const next = await api.getCommitments(token);
      setItems(next.commitments.filter((c) => c.status === 'pending'));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refresh();
              setRefreshing(false);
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
          <Text style={{ fontFamily: fonts.bold, fontSize: 28, letterSpacing: -0.6, color: colors.ink, fontVariant: ['tabular-nums'] }}>
            {formatGHS(reservedTotal)}
          </Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.goldText }}>
            Stays set aside past due date until you confirm payment.
          </Text>
        </View>

        <View style={{ gap: 10 }}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Bills &amp; debt</Text>
          {billsAndDebt.length === 0 ? (
            <SurfaceCard style={{ padding: 18 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
                No pending bills or debt repayments. Tap Plan to add one.
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              {billsAndDebt.map((item, idx) => {
                const isDebt = item.kind === 'debt';
                const accent = isDebt ? colors.debt : colors.goldText;
                const bg = isDebt ? colors.debtSoft : colors.goldSoft;
                return (
                  <View key={item.id}>
                    <View style={styles.row}>
                      <View style={[styles.iconBox, { backgroundColor: bg }]}>
                        <MaterialIcons name={isDebt ? 'handshake' : 'event-note'} size={19} color={accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: colors.ink }]}>{item.title}</Text>
                        <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                          Due {(item.dueDate || '').slice(0, 10)} · {item.recurrence}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 6 }}>
                        <Text style={[styles.amount, { color: accent }]}>{formatGHS(item.amountPesewas)}</Text>
                        <PressScale
                          disabled={busyId === item.id || !defaultAccountId}
                          onPress={() => confirmItem(item.id)}
                          haptic
                          style={[styles.confirmChip, { backgroundColor: bg }]}
                        >
                          <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: accent }}>
                            {busyId === item.id ? 'Posting...' : 'Mark paid'}
                          </Text>
                        </PressScale>
                      </View>
                    </View>
                    {idx < billsAndDebt.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                  </View>
                );
              })}
            </SurfaceCard>
          )}
        </View>

        <View style={{ gap: 10 }}>
          <Text style={[styles.sectionTitle, { color: colors.ink }]}>Expected income</Text>
          {expectedIncome.length === 0 ? (
            <SurfaceCard style={{ padding: 18 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
                No expected income scheduled. Expected money never counts toward available-to-spend until confirmed.
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              {expectedIncome.map((item, idx) => (
                <View key={item.id}>
                  <View style={styles.row}>
                    <View style={[styles.iconBox, { backgroundColor: colors.incomeSoft }]}>
                      <MaterialIcons name="schedule" size={19} color={colors.income} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.ink }]}>{item.title}</Text>
                      <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                        Expected {(item.dueDate || '').slice(0, 10)} · Not yet counted
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Text style={[styles.amount, { color: colors.income }]}>{formatGHS(item.amountPesewas, { signed: true })}</Text>
                      <PressScale
                        disabled={busyId === item.id || !defaultAccountId}
                        onPress={() => confirmItem(item.id)}
                        haptic
                        style={[styles.confirmChip, { backgroundColor: colors.incomeSoft }]}
                      >
                        <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.income }}>
                          {busyId === item.id ? 'Posting...' : 'Confirm receipt'}
                        </Text>
                      </PressScale>
                    </View>
                  </View>
                  {idx < expectedIncome.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                </View>
              ))}
            </SurfaceCard>
          )}
        </View>
      </ScrollView>
      <BottomNav active="upcoming" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 16 },
  planBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 12 },
  reservedBanner: { padding: 18, borderRadius: 18, borderWidth: 1, gap: 6 },
  sectionTitle: { fontFamily: fonts.bold, fontSize: 15 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  iconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  confirmChip: { height: 26, paddingHorizontal: 10, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1 },
});
