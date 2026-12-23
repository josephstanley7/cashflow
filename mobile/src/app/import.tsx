import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError, type ImportStatus } from '@/data/api';
import { useSession } from '@/data/session';
import { parseStatementCsv } from '@/data/statement-csv';
import { fonts, formatGHS } from '@/theme/tokens';

const MAX_FILE_BYTES = 1_000_000;
const statusLabels: Record<ImportStatus, string> = {
  imported: 'Posted',
  already_imported: 'Already posted from this file',
  date_out_of_range: 'Outside the period after the opening balance through today',
  possible_duplicate: 'Possible duplicate. Check your activity before selecting it again.',
};

export default function ImportReviewScreen() {
  const { accountId: requestedAccount } = useLocalSearchParams<{ accountId?: string }>();
  const insets = useSafeAreaInsets();
  const { ready, token, summary, colors, refresh } = useSession();
  const accounts = summary?.accounts ?? [];
  const [accountId, setAccountId] = useState(requestedAccount);
  const [statement, setStatement] = useState<(ReturnType<typeof parseStatementCsv> & { digest: string }) | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [statuses, setStatuses] = useState<Partial<Record<number, ImportStatus>>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const account = accounts.find((item) => item.id === accountId);
  const repeatedRows = new Map<string, number>();
  for (const row of statement?.rows ?? []) {
    const key = JSON.stringify([row.financialDate, row.title, row.signedPesewas]);
    repeatedRows.set(key, (repeatedRows.get(key) ?? 0) + 1);
  }

  if (ready && !token) return <Redirect href="/onboarding" />;

  function resetReview() {
    setStatement(null);
    setSelected([]);
    setStatuses({});
    setMessage('');
  }

  async function pickFile() {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    let cachedFile: File | undefined;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', 'application/pdf', 'application/octet-stream'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      resetReview();
      const asset = result.assets[0];
      const file = new File(asset.uri);
      // Native picker returns an app-owned copy when copyToCacheDirectory is enabled.
      if (process.env.EXPO_OS !== 'web') cachedFile = file;
      if (asset.name.toLowerCase().endsWith('.pdf')) {
        setMessage('PDF statements are not supported yet. Choose a GHS CSV export.');
        return;
      }
      if (!asset.name.toLowerCase().endsWith('.csv')) throw new Error('Choose a .csv file.');
      if ((asset.size ?? file.size) > MAX_FILE_BYTES || file.size > MAX_FILE_BYTES) {
        throw new Error('Choose a file under 1 MB.');
      }
      const text = await file.text();
      if (new TextEncoder().encode(text).length > MAX_FILE_BYTES) throw new Error('Choose a file under 1 MB.');
      const parsed = parseStatementCsv(text);
      const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, text);
      setStatement({ ...parsed, digest });
    } catch (error) {
      setMessage(error instanceof Error && !error.message.includes('file://')
        ? error.message : 'Could not open this statement. Try another CSV.');
    } finally {
      try { cachedFile?.delete(); } catch { /* The OS can clear an unavailable cache copy. */ }
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function approve() {
    if (busyRef.current || !token || !account || !statement || !selected.length) return;
    busyRef.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await api.approveStatement(token, {
        accountId: account.id,
        fileDigest: statement.digest,
        rows: statement.rows.filter((row) => selected.includes(row.row)).map((row) => ({
          ...row,
          acceptPossibleDuplicate: statuses[row.row] === 'possible_duplicate',
        })),
      });
      setStatuses((previous) => {
        const updated = { ...previous };
        for (const outcome of result.outcomes) updated[outcome.row] = outcome.status;
        return updated;
      });
      setSelected([]);
      const posted = result.outcomes.filter((outcome) => outcome.status === 'imported').length;
      setMessage(posted ? String(posted) + ' posted. Check the status next to each reviewed row.' : 'No new transactions posted. Check the row statuses below.');
      void refresh().catch(() => {});
    } catch (error) {
      setMessage(error instanceof ApiError && error.code === 'account_unavailable'
        ? 'This account is no longer available. Choose another account.'
        : 'Could not verify the result. Retry the same selection to check without posting twice.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.canvas }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, gap: 16 }}>
      <ModalHeader title="Import statement" subtitle="Review before posting" />
      <SurfaceCard style={{ padding: 16, gap: 10 }}>
        <Text style={{ fontFamily: fonts.bold, color: colors.ink, fontSize: 17 }}>Destination account</Text>
        {accounts.length === 0 && <Text style={{ color: colors.inkMuted }}>Set up an account before importing.</Text>}
        {accounts.map((item) => (
          <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked: item.id === accountId }}
            disabled={busy}
            onPress={() => {
              if (item.id === accountId) return;
              setAccountId(item.id);
              resetReview();
            }}
            style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12, backgroundColor: item.id === accountId ? colors.incomeSoft : colors.soft }}>
            <Text style={{ fontFamily: fonts.semiBold, color: colors.ink }}>
              {item.name}{item.id === accountId ? ' · Selected' : ''}
            </Text>
          </Pressable>
        ))}
        <Text style={{ color: colors.inkMuted }}>
          Use a GHS CSV with Date, Description, Amount. Use YYYY-MM-DD dates and negative amounts for money out.
        </Text>
        {account?.openingDate && <Text style={{ color: colors.inkMuted }}>Choose rows dated after {account.openingDate}, the opening balance date.</Text>}
        {account && <SecondaryButton label={statement ? 'Choose another CSV' : 'Choose statement'} icon="upload-file" onPress={() => void pickFile()} />}
      </SurfaceCard>
      {!!message && <Text accessibilityLiveRegion="polite" style={{ color: colors.ink }}>{message}</Text>}
      {statement && (
        <>
          <Text style={{ fontFamily: fonts.semiBold, color: colors.ink }}>
            Select the rows to post to {account?.name}. Leave transfers between your own accounts unchecked.
          </Text>
          {statement.errors.map((error, idx) => <Text key={`${idx}-${error}`} style={{ color: colors.expense }}>{error}</Text>)}
          {statement.rows.map((row) => {
            const checked = selected.includes(row.row);
            const beforeOpening = account?.openingDate && row.financialDate <= account.openingDate;
            const status = statuses[row.row] ?? (beforeOpening ? 'date_out_of_range' : undefined);
            const locked = !!status && status !== 'possible_duplicate';
            const repeated = (repeatedRows.get(JSON.stringify([row.financialDate, row.title, row.signedPesewas])) ?? 0) > 1;
            const recentMatch = summary?.recentTransactions.some((transaction) =>
              transaction.financialDate.slice(0, 10) === row.financialDate &&
              transaction.effects.some((effect) => effect.accountId === accountId && effect.signedPesewas === row.signedPesewas)
            );
            return (
              <Pressable key={row.row} accessibilityRole="checkbox" accessibilityState={{ checked, disabled: locked || busy }}
                disabled={locked || busy}
                onPress={() => setSelected((prior) => prior.includes(row.row) ? prior.filter((n) => n !== row.row) : [...prior, row.row])}
                style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: checked ? colors.incomeSoft : colors.surface }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontFamily: fonts.semiBold, color: colors.ink }}>{row.title}</Text>
                  <Text style={{ color: colors.inkMuted }}>Row {row.row} · {row.financialDate}</Text>
                  {status && <Text style={{ color: colors.inkMuted }}>{statusLabels[status]}</Text>}
                  {!status && repeated && <Text style={{ color: colors.goldText }}>This entry appears more than once in the file.</Text>}
                  {!status && recentMatch && <Text style={{ color: colors.goldText }}>Possible match in recent activity.</Text>}
                  {checked && <Text style={{ color: colors.income }}>Selected</Text>}
                </View>
                <Text style={{ color: row.signedPesewas < 0 ? colors.expense : colors.income, fontVariant: ['tabular-nums'] }}>
                  {formatGHS(row.signedPesewas, { signed: true })}
                </Text>
              </Pressable>
            );
          })}
          <PrimaryButton label={'Post ' + selected.length + ' selected to ' + (account?.name ?? 'account')} icon="check"
            disabled={!account || !selected.length || busy} loading={busy} onPress={() => void approve()} />
        </>
      )}
    </ScrollView>
  );
}
