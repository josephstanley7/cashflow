import React, { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { monthEnd, reservedAmount, reservedItems } from '@/data/estimate';
import { useSession } from '@/data/session';
import { fonts, formatGHS } from '@/theme/tokens';

export default function EstimateBreakdownScreen() {
  const insets = useSafeAreaInsets();
  const { summary, colors, estimatePreference, setEstimatePreference } = useSession();
  const today = new Date().toISOString().slice(0, 10);
  const [through, setThrough] = useState(() => estimatePreference.through && estimatePreference.through >= today ? estimatePreference.through : monthEnd());
  const [reserve, setReserve] = useState(() => estimatePreference.reservePesewas ? (estimatePreference.reservePesewas / 100).toFixed(2) : '');
  const [saveMessage, setSaveMessage] = useState('');
  const [defaultPeriod, setDefaultPeriod] = useState(!estimatePreference.through);
  const validReserve = /^\d*(\.\d{0,2})?$/.test(reserve) && Number.isSafeInteger(Math.round(Number(reserve) * 100));
  const reserveAmount = validReserve ? Math.round(Number(reserve) * 100) : 0;
  const items = reservedItems(summary?.pendingCommitments ?? [], through);
  const confirmed = summary?.confirmedPesewas ?? 0;
  const available = confirmed - items.reduce((sum, item) => sum + reservedAmount(item), 0) - reserveAmount;
  const row = (label: string, amount: number) => (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, padding: 12 }}>
      <Text style={{ fontFamily: fonts.medium, color: colors.inkMuted, flex: 1 }}>{label}</Text>
      <Text style={{ fontFamily: fonts.bold, color: colors.ink, fontVariant: ['tabular-nums'] }}>{formatGHS(amount)}</Text>
    </View>
  );
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 12, paddingBottom: 32, gap: 16 }}>
      <ModalHeader title="Available to spend" subtitle="Explore your estimate" />
      <SurfaceCard style={{ padding: 16, gap: 12 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.bold }}>Reserve through</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[['Today', today], ['Month end', monthEnd()]].map(([label, date]) => (
            <PressScale key={label} onPress={() => { setThrough(date); setDefaultPeriod(label === 'Month end'); setSaveMessage(''); }}
              style={{ padding: 10, borderRadius: 10, backgroundColor: through === date ? colors.incomeSoft : colors.soft }}>
              <Text style={{ color: colors.ink }}>{label}</Text>
            </PressScale>
          ))}
        </View>
        <CalendarDateField label="End date" value={through} onChange={(date) => {
          const limit = new Date(); limit.setUTCFullYear(limit.getUTCFullYear() + 1);
          const max = limit.toISOString().slice(0, 10);
          setThrough(date < today ? today : date > max ? max : date); setDefaultPeriod(false); setSaveMessage('');
        }} />
        <Text style={{ color: colors.inkMuted }}>Extra reserve (GH₵)</Text>
        <TextInput value={reserve} onChangeText={(value) => { setReserve(value); setSaveMessage(''); }} keyboardType="decimal-pad" placeholder="0.00"
          placeholderTextColor={colors.inkMuted} style={{ color: colors.ink, backgroundColor: colors.soft, padding: 12, borderRadius: 10 }} />
        {!validReserve && <Text style={{ color: colors.expense }}>Enter a non-negative amount with up to two decimals.</Text>}
      </SurfaceCard>
      <SurfaceCard>
        {row('Confirmed across all accounts', confirmed)}
        {items.map((item) => <View key={item.id}>{row(item.title + ' (reserved)', -reservedAmount(item))}</View>)}
        {row('Extra reserve', -reserveAmount)}
        {row('Estimated available', available)}
      </SurfaceCard>
      <Text style={{ color: colors.inkMuted }}>
        This preview includes overdue bills and all flexible debts with fixed interest. All accounts, including Susu, are counted. Check whether funds are accessible before spending. Expected income is excluded until received.
      </Text>
      <PrimaryButton label="Save estimate settings" disabled={!validReserve} onPress={() => {
        void setEstimatePreference({ through: defaultPeriod ? null : through, reservePesewas: reserveAmount })
          .then(() => setSaveMessage('Saved on this device.')).catch(() => setSaveMessage('Could not save settings.'));
      }} />
      {!!saveMessage && <Text style={{ color: colors.inkMuted }}>{saveMessage}</Text>}
      <Text style={{ color: colors.inkMuted }}>Saved settings also apply to Today on this device. A selected date resets to month end after it passes.</Text>
    </ScrollView>
  );
}
