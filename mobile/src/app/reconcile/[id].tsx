import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

function parseMoneyPesewas(raw: string): number | null {
  const normalized = raw.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  const pesewas = Number(whole) * 100 + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(pesewas) ? pesewas : null;
}

export default function ReconcileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token, summary, colors, refresh } = useSession();

  const account = summary?.accounts.find((a) => a.id === id);
  const recorded = account?.balancePesewas ?? 0;

  const [observedText, setObservedText] = useState(() => (account ? (account.balancePesewas / 100).toFixed(2) : ''));
  const hasEditedRef = useRef(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (account && !hasEditedRef.current) {
      setObservedText((account.balancePesewas / 100).toFixed(2));
    }
  }, [account]);

  const parsedPesewas = parseMoneyPesewas(observedText);
  const observedPesewas = parsedPesewas ?? recorded;
  const diff = observedPesewas - recorded;

  async function handleReconcile() {
    if (loading || !token || !account) return;
    setError(null);
    if (parsedPesewas === null || parsedPesewas < 0) {
      setError('Enter a valid non-negative balance (e.g. 0.00).');
      return;
    }
    setLoading(true);
    try {
      await api.reconcileAccount(token, account.id, {
        requestId: newRequestId(),
        observedPesewas: parsedPesewas,
        reason: reason.trim() || 'Manual balance reconciliation',
      });
      await refresh();
      router.back();
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not save reconciliation');
    } finally {
      setLoading(false);
    }
  }

  if (!account) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.canvas }}
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}
      >
        <ModalHeader title="Reconcile account" />
        <SurfaceCard style={{ padding: 20, gap: 12 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: colors.ink }}>Account not found</Text>
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
            This account could not be found. It may have been removed or your accounts are still loading.
          </Text>
          <SecondaryButton label="Go back" onPress={() => router.back()} />
        </SurfaceCard>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12 }]}>
        <ModalHeader title="Reconcile account" subtitle={account.name} />

        <SurfaceCard style={{ padding: 18, gap: 6, borderColor: colors.strong, borderWidth: 1.5 }}>
          <Text style={{ fontFamily: fonts.semiBold, fontSize: 12, color: colors.inkMuted }}>
            Actual {account.name} balance right now
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.inkMuted }}>GH₵</Text>
            <TextInput
              value={observedText}
              onChangeText={(text) => {
                hasEditedRef.current = true;
                setObservedText(text);
              }}
              keyboardType="decimal-pad"
              style={{ flex: 1, fontFamily: fonts.bold, fontSize: 34, color: colors.ink, fontVariant: ['tabular-nums'] }}
            />
          </View>
        </SurfaceCard>

        <SurfaceCard>
          <View style={styles.row}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>Recorded in Cashflow</Text>
            <Text style={{ fontFamily: fonts.semiBold, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {formatGHS(recorded)}
            </Text>
          </View>
          <View style={{ height: 1, backgroundColor: colors.divider }} />
          <View style={styles.row}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>Difference</Text>
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 14,
                color: diff === 0 ? colors.income : colors.expense,
                fontVariant: ['tabular-nums'],
              }}
            >
              {formatGHS(diff, { signed: true })}
            </Text>
          </View>
        </SurfaceCard>

        {diff !== 0 ? (
          <>
            <View style={[styles.notice, { backgroundColor: colors.expenseSoft }]}>
              <MaterialIcons name="info" size={18} color={colors.expense} />
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.expense, flex: 1 }}>
                Recording this posts an auditable adjustment transaction and preserves your ledger trail.
              </Text>
            </View>
            <SurfaceCard style={{ padding: 16, gap: 4 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>Reason (optional)</Text>
              <TextInput
                value={reason}
                onChangeText={setReason}
                placeholder="Missed cash spending or bank fee"
                placeholderTextColor={colors.inkSubtle}
                style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.ink }}
              />
            </SurfaceCard>
          </>
        ) : null}

        {error ? <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense }}>{error}</Text> : null}

        <View style={{ marginTop: 12 }}>
          <PrimaryButton
            label={diff === 0 ? 'Confirm balance matches' : `Record adjustment (${formatGHS(diff, { signed: true })})`}
            icon="fact-check"
            loading={loading}
            onPress={handleReconcile}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
});
