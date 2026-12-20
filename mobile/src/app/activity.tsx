import { MaterialIcons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, PressScale, PrimaryButton, ScreenHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, type LedgerTransaction } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

type FilterKind = 'all' | 'expense' | 'income' | 'transfer';

export default function ActivityScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { ready, token, summary, colors, refresh } = useSession();

  const [transactions, setTransactions] = useState<LedgerTransaction[]>(summary?.recentTransactions ?? []);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!token) return;
    void api
      .getTransactions(token, filter === 'all' ? undefined : filter)
      .then((r) => setTransactions(r.transactions))
      .catch(() => {});
  }, [token, filter, summary]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        (t.note || '').toLowerCase().includes(q) ||
        (t.category || '').toLowerCase().includes(q) ||
        t.effects.some((e) => e.accountName.toLowerCase().includes(q))
    );
  }, [transactions, search]);

  if (ready && !token) return <Redirect href="/onboarding" />;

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
            placeholder="Search merchant, account, or note"
            placeholderTextColor={colors.inkSubtle}
            style={{ flex: 1, fontFamily: fonts.regular, fontSize: 14, color: colors.ink }}
          />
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
                onPress={() => setFilter(k)}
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
          <SurfaceCard>
            {filtered.map((tx, idx) => {
              const isExp = tx.kind === 'expense';
              const isInc = tx.kind === 'income';
              const amtColor = isExp ? colors.expense : isInc ? colors.income : colors.info;
              const amtBg = isExp ? colors.expenseSoft : isInc ? colors.incomeSoft : colors.infoSoft;
              const signed = isExp ? -tx.amountPesewas : tx.amountPesewas;
              const accountSummary =
                tx.kind === 'transfer' && tx.effects.length === 2
                  ? `${tx.effects[0].accountName} -> ${tx.effects[1].accountName}`
                  : tx.effects[0]?.accountName || 'Account';

              return (
                <View key={tx.id}>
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
                        {accountSummary} · {tx.financialDate.slice(0, 10)}
                      </Text>
                    </View>
                    <Text style={[styles.amount, { color: amtColor }]}>
                      {tx.kind === 'transfer' ? formatGHS(tx.amountPesewas) : formatGHS(signed, { signed: true })}
                    </Text>
                  </PressScale>
                  {idx < filtered.length - 1 ? <View style={[styles.divider, { backgroundColor: colors.divider }]} /> : null}
                </View>
              );
            })}
          </SurfaceCard>
        )}
      </ScrollView>
      <BottomNav active="activity" />
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 14 },
  importBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1 },
  chip: { height: 34, paddingHorizontal: 13, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  emptyIcon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
  iconBox: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontFamily: fonts.semiBold, fontSize: 15 },
  rowSub: { fontFamily: fonts.regular, fontSize: 12, marginTop: 2 },
  amount: { fontFamily: fonts.bold, fontSize: 15, fontVariant: ['tabular-nums'] },
  divider: { height: 1 },
});
