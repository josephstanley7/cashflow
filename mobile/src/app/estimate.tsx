import { MaterialIcons } from '@expo/vector-icons';
import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

export default function EstimateBreakdownScreen() {
  const insets = useSafeAreaInsets();
  const { summary, colors } = useSession();

  const currentMonthYm = new Date().toISOString().slice(0, 7);
  const reservedCommitments = (summary?.pendingCommitments ?? []).filter(
    (c) =>
      (c.kind === 'subscription' || c.kind === 'bill' || c.kind === 'debt') &&
      (c.dueDate || '').slice(0, 7) <= currentMonthYm
  );
  const expected = (summary?.pendingCommitments ?? []).filter((c) => c.kind === 'expected_income');

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
    >
      <ModalHeader title="Available to spend" subtitle="How it is calculated" />

      <SurfaceCard>
        <View style={styles.row}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
            Confirmed across {summary?.accounts.length ?? 0} accounts
          </Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] }}>
            {formatGHS(summary?.confirmedPesewas ?? 0)}
          </Text>
        </View>
        {reservedCommitments.map((b) => (
          <View key={b.id}>
            <View style={{ height: 1, backgroundColor: colors.divider }} />
            <View style={styles.row}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>{b.title} (reserved)</Text>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.goldText, fontVariant: ['tabular-nums'] }}>
                {formatGHS(-b.amountPesewas)}
              </Text>
            </View>
          </View>
        ))}
        <View style={{ height: 1, backgroundColor: colors.divider }} />
        <View style={styles.row}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink }}>Estimated available</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.income, fontVariant: ['tabular-nums'] }}>
            {formatGHS(summary?.availablePesewas ?? 0)}
          </Text>
        </View>
      </SurfaceCard>

      {expected.length > 0 ? (
        <View style={[styles.note, { backgroundColor: colors.soft }]}>
          <MaterialIcons name="schedule" size={18} color={colors.inkMuted} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.inkMuted, flex: 1 }}>
            Expected income ({formatGHS(expected.reduce((a, b) => a + b.amountPesewas, 0))}) is excluded until you confirm receipt.
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
});
