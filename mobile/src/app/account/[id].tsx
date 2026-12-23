import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PressScale, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, type AccountItem } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

export default function AccountDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, colors } = useSession();

  const [account, setAccount] = useState<AccountItem | null>(null);
  const [trail, setTrail] = useState<
    { id: string; kind: string; signedPesewas: number; financialDate: string; category: string | null; note: string | null }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(
    async (isRefresh = false) => {
      if (!token || !id) return;
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await api.getAccountDetail(token, id);
        setAccount(res.account);
        setTrail(res.trail);
      } catch {
        setError('Could not load account details. Check your connection and try again.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, id]
  );

  useFocusEffect(
    useCallback(() => {
      void loadDetail(false);
    }, [loadDetail])
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={() => void loadDetail(true)} tintColor={colors.ink} />
      }
    >
      <ModalHeader title={account?.name || 'Account'} subtitle={account?.accessNote || account?.kind || ''} />

      {loading ? (
        <ActivityIndicator size="large" color={colors.strong} style={{ marginTop: 32 }} />
      ) : error && !account ? (
        <SurfaceCard style={{ padding: 20, gap: 12 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }}>Unable to load account</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>{error}</Text>
          <SecondaryButton label="Retry" icon="refresh" onPress={() => void loadDetail(false)} />
        </SurfaceCard>
      ) : account ? (
        <>
          <SurfaceCard style={{ padding: 20, gap: 12 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted }}>Confirmed balance</Text>
            <Text style={{ fontFamily: fonts.display, fontSize: 38, color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {formatGHS(account.balancePesewas)}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PressScale onPress={() => router.push(`/reconcile/${account.id}`)} style={[styles.chip, { backgroundColor: colors.soft }]}>
                <MaterialIcons name="fact-check" size={16} color={colors.ink} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>Reconcile</Text>
              </PressScale>
              <PressScale onPress={() => router.push({ pathname: '/import', params: { accountId: account.id } })} style={[styles.chip, { backgroundColor: colors.soft }]}>
                <MaterialIcons name="upload-file" size={16} color={colors.ink} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>Import</Text>
              </PressScale>
              <PressScale onPress={() => router.push({ pathname: '/add', params: { kind: 'transfer' } })} style={[styles.chip, { backgroundColor: colors.soft }]}>
                <MaterialIcons name="swap-horiz" size={16} color={colors.ink} />
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>Transfer</Text>
              </PressScale>
            </View>
          </SurfaceCard>

          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>Account trail</Text>
          {trail.length === 0 ? (
            <SurfaceCard style={{ padding: 18 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
                No posted movements yet. Opening balance: {formatGHS(account.openingPesewas ?? 0)}.
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              {trail.map((item, idx) => (
                <View key={item.id}>
                  <View style={styles.row}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
                        {item.note || item.category || item.kind}
                      </Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                        {item.financialDate.slice(0, 10)} · {item.kind}
                      </Text>
                    </View>
                    <Text
                      style={{
                        fontFamily: fonts.bold,
                        fontSize: 15,
                        color: item.signedPesewas < 0 ? colors.expense : colors.income,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {formatGHS(item.signedPesewas, { signed: true })}
                    </Text>
                  </View>
                  {idx < trail.length - 1 ? <View style={{ height: 1, backgroundColor: colors.divider }} /> : null}
                </View>
              ))}
            </SurfaceCard>
          )}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  chip: { flex: 1, height: 38, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13 },
});
