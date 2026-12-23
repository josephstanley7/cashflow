import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, TabFade, PressScale, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { BalanceSplitRing } from '@/components/ui/InsightsCharts';
import { OdometerText } from '@/components/ui/MotionPrimitives';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

export default function AccountsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, summary, colors, refresh } = useSession();
  const [refreshing, setRefreshing] = React.useState(false);

  if (ready && !token) return <Redirect href="/onboarding" />;

  const accounts = summary?.accounts ?? [];
  const negativeAccounts = accounts.filter((a) => a.balancePesewas < 0);

  const iconForKind = (kind: string): { icon: keyof typeof MaterialIcons.glyphMap; bg: string; fg: string; label: string } => {
    if (kind === 'momo') return { icon: 'phone-android', bg: colors.infoSoft, fg: colors.info, label: 'Mobile money' };
    if (kind === 'bank') return { icon: 'account-balance', bg: colors.incomeSoft, fg: colors.income, label: 'Bank account' };
    if (kind === 'susu') return { icon: 'savings', bg: colors.debtSoft, fg: colors.debt, label: 'Savings group' };
    return { icon: 'payments', bg: colors.goldSoft, fg: colors.goldText, label: 'Cash on hand' };
  };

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
          title="Accounts"
          subtitle={`${accounts.length} active account${accounts.length === 1 ? '' : 's'}`}
          rightAction={
            <PressScale
              onPress={() => router.push('/onboarding')}
              style={[styles.addBtn, { backgroundColor: colors.strong }]}
            >
              <MaterialIcons name="add" size={18} color="#FFFFFF" />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: '#FFFFFF' }}>Add</Text>
            </PressScale>
          }
        />

        {negativeAccounts.length > 0 ? (
          <View style={[styles.alertCard, { backgroundColor: colors.expenseSoft, borderColor: '#E6BFB5' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>{negativeAccounts[0].name}</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.expense, fontVariant: ['tabular-nums'] }}>
                {formatGHS(negativeAccounts[0].balancePesewas)}
              </Text>
            </View>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.expense }}>
              Negative balance. Review missed entries or reconcile this account.
            </Text>
          </View>
        ) : null}

        <SurfaceCard style={{ padding: 18, gap: 10 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.inkMuted }}>Combined confirmed balance</Text>
          <OdometerText
            value={formatGHS(summary?.confirmedPesewas ?? 0)}
            style={{ fontFamily: fonts.bold, fontSize: 32, letterSpacing: -0.9, color: colors.ink, fontVariant: ['tabular-nums'] }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkSubtle }}>
              Includes Susu · Derived from ledger
            </Text>
            {accounts[0] ? (
              <PressScale
                onPress={() => router.push(`/reconcile/${accounts[0].id}`)}
                style={[styles.reconcileChip, { backgroundColor: colors.soft }]}
              >
                <MaterialIcons name="fact-check" size={15} color={colors.ink} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.ink }}>Reconcile</Text>
              </PressScale>
            ) : null}
          </View>
        </SurfaceCard>

        {accounts.length > 0 && accounts.some((a) => a.balancePesewas > 0) ? (
          <SurfaceCard style={{ padding: 16, gap: 12 }}>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.ink }}>
              Balance split by type
            </Text>
            <BalanceSplitRing accounts={accounts} />
          </SurfaceCard>
        ) : null}

        {accounts.length > 0 ? (
          <SurfaceCard>
            {accounts.map((acc, idx) => {
              const meta = iconForKind(acc.kind);
              return (
                <View key={acc.id}>
                  <PressScale onPress={() => router.push(`/account/${acc.id}`)} style={styles.row}>
                    <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                      <MaterialIcons name={meta.icon} size={20} color={meta.fg} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowTitle, { color: colors.ink }]}>{acc.name}</Text>
                      <Text style={[styles.rowSub, { color: colors.inkMuted }]}>
                        {acc.accessNote ? `${meta.label} · ${acc.accessNote}` : `${meta.label} · Active`}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.amount,
                        { color: acc.balancePesewas < 0 ? colors.expense : colors.ink },
                      ]}
                    >
                      {formatGHS(acc.balancePesewas)}
                    </Text>
                  </PressScale>
                  {idx < accounts.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                </View>
              );
            })}
          </SurfaceCard>
        ) : null}

        <SurfaceCard>
          <PressScale
            onPress={() => router.push({ pathname: '/add', params: { kind: 'transfer' } })}
            style={styles.actionRow}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <MaterialIcons name="swap-horiz" size={20} color={colors.info} />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.ink }}>Transfer between accounts</Text>
            </View>
            <MaterialIcons name="chevron-right" size={18} color={colors.inkSubtle} />
          </PressScale>
          <View style={[styles.divider, { backgroundColor: colors.divider }]} />
          <PressScale onPress={() => router.push('/import')} style={styles.actionRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <MaterialIcons name="upload-file" size={20} color={colors.goldText} />
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.ink }}>Import CSV statement</Text>
            </View>
            <MaterialIcons name="chevron-right" size={18} color={colors.inkSubtle} />
          </PressScale>
        </SurfaceCard>
      </ScrollView>
      </TabFade>
      <BottomNav active="accounts" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 112, gap: 16 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: 12 },
  alertCard: { padding: 16, borderRadius: 18, borderWidth: 1, gap: 6 },
  reconcileChip: { flexDirection: 'row', alignItems: 'center', gap: 5, height: 30, paddingHorizontal: 10, borderRadius: 9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  iconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  divider: { height: 1 },
  actionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
});
