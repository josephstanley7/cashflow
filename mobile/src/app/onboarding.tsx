import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useMemo, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { ModalHeader, PressScale, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { getGoogleIdToken } from '@/data/google-auth';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId } from '@/theme/tokens';

type Step = 'welcome' | 'goal' | 'pick-accounts' | 'auth' | 'wizard' | 'more' | 'single-add';
type AccountKind = 'momo' | 'bank' | 'cash' | 'susu' | 'other';
type StandardAccountKind = 'momo' | 'bank' | 'cash';

const GOALS = [
  { id: 'safe', label: "See what's safe to spend", icon: 'account-balance-wallet' as const },
  { id: 'bills', label: 'Reserve upcoming bills', icon: 'event-note' as const },
  { id: 'momo', label: 'Track MoMo, bank & cash', icon: 'phone-android' as const },
  { id: 'debt', label: 'Keep track of debts & Susu', icon: 'handshake' as const },
];

const STANDARD_ACCOUNTS: {
  kind: StandardAccountKind;
  title: string;
  nameLabel: string;
  defaultName: string;
  placeholder: string;
  icon: keyof typeof MaterialIcons.glyphMap;
}[] = [
  { kind: 'momo', title: 'Mobile Money', nameLabel: 'Mobile Money name', defaultName: '', placeholder: 'e.g. MTN MoMo, Telecel Cash, AT Money', icon: 'phone-android' },
  { kind: 'bank', title: 'Bank Account', nameLabel: 'Bank name', defaultName: '', placeholder: 'e.g. Ecobank, Stanbic, Fidelity, GCB', icon: 'account-balance' },
  { kind: 'cash', title: 'Cash on Hand', nameLabel: 'Account name', defaultName: 'Cash', placeholder: 'e.g. Cash or Wallet', icon: 'payments' },
];

const MONEY_RE = /^\d+(\.\d{1,2})?$/;

function friendlyAccountError(code: string): string {
  switch (code) {
    case 'duplicate_account_name':
      return 'You already have an active account with that name.';
    case 'invalid_account_name':
      return 'Enter an account name between 1 and 80 characters.';
    case 'invalid_opening_pesewas':
      return 'Enter a valid non-negative opening balance.';
    case 'invalid_opening_date':
      return 'Choose an opening balance date on or before today.';
    case 'invalid_access_note':
      return 'Access note must be 120 characters or fewer.';
    default:
      return code.replace(/_/g, ' ');
  }
}

function ProgressHeader({ progress, onBack }: { progress: number; onBack: () => void }) {
  const { colors } = useSession();
  const reduced = useReducedMotion();

  const barStyle = useAnimatedStyle(() => ({
    width: reduced ? `${progress * 100}%` : withTiming(`${progress * 100}%`, { duration: 240, easing: Easing.bezier(0.23, 1, 0.32, 1) }),
  }));

  return (
    <View style={styles.progRow}>
      <PressScale
        onPress={onBack}
        accessibilityLabel="Go back"
        style={[styles.backCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <MaterialIcons name="arrow-back" size={20} color={colors.ink} />
      </PressScale>
      <View style={[styles.progTrack, { backgroundColor: colors.soft }]}>
        <Animated.View style={[styles.progFill, { backgroundColor: colors.strong }, barStyle]} />
      </View>
      <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.inkMuted, width: 34, textAlign: 'right' }}>
        {Math.round(progress * 100)}%
      </Text>
    </View>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { colors, signInWithToken, token, summary, refresh } = useSession();

  const hasExistingAccounts = (summary?.accounts.length ?? 0) > 0;
  const [step, setStep] = useState<Step>(() => {
    if (!token) return 'welcome';
    return hasExistingAccounts ? 'single-add' : 'wizard';
  });

  // Duolingo personalization state
  const [selectedGoal, setSelectedGoal] = useState('safe');
  const [selectedKinds, setSelectedKinds] = useState<StandardAccountKind[]>(['momo', 'bank', 'cash']);

  // Auth state
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');

  // Guided wizard state
  const activeQueue = useMemo(() => {
    const picked = STANDARD_ACCOUNTS.filter((a) => selectedKinds.includes(a.kind));
    return picked.length > 0 ? picked : STANDARD_ACCOUNTS;
  }, [selectedKinds]);

  const [wizardIdx, setWizardIdx] = useState(0);
  const [wizardName, setWizardName] = useState(() => STANDARD_ACCOUNTS[0].defaultName);
  const [wizardAmount, setWizardAmount] = useState('');
  const [openingDate, setOpeningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [addedAccounts, setAddedAccounts] = useState<{ name: string; kind: AccountKind; pesewas: number }[]>([]);
  const wizardReqIds = useRef<Record<number, string>>({});

  // Single-add state
  const [accName, setAccName] = useState('');
  const [openingGHS, setOpeningGHS] = useState('');
  const [accessNote, setAccessNote] = useState('');
  const [singleReqId, setSingleReqId] = useState(() => newRequestId());

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleKind(k: StandardAccountKind) {
    void Haptics.selectionAsync();
    setSelectedKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
  }

  function startWizardAt(idx: number) {
    setError(null);
    if (idx < activeQueue.length) {
      setWizardIdx(idx);
      setWizardName(activeQueue[idx].defaultName);
      setWizardAmount('');
      setOpeningDate(new Date().toISOString().slice(0, 10));
      setStep('wizard');
    } else {
      setStep('more');
    }
  }

  async function handleAuth() {
    setError(null);
    setLoading(true);
    try {
      const res =
        authMode === 'register'
          ? await api.register({ email: email.trim(), displayName: displayName.trim() || 'Joseph', password })
          : await api.login({ email: email.trim(), password });
      const freshSummary = await signInWithToken(res.token, res.user);
      const existingCount = freshSummary?.accounts.length ?? 0;
      if (authMode === 'register' || existingCount === 0) {
        wizardReqIds.current = {};
        startWizardAt(0);
      } else {
        router.replace('/');
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.code.replace(/_/g, ' ') : 'Could not connect to Neon backend');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    setLoading(true);
    try {
      const idToken = await getGoogleIdToken();
      const res = await api.googleSignIn(idToken);
      const freshSummary = await signInWithToken(res.token, res.user);
      const existingCount = freshSummary?.accounts.length ?? 0;
      if (authMode === 'register' || existingCount === 0) {
        wizardReqIds.current = {};
        startWizardAt(0);
      } else {
        router.replace('/');
      }
    } catch (e) {
      const code = e instanceof ApiError ? e.code : e instanceof Error ? e.message : '';
      setError(code === 'account_link_required'
        ? 'This email already has a password account. Sign in with your password first; accounts are never linked by email alone.'
        : code === 'google_signin_requires_dev_build' ? 'Google sign-in requires a custom dev or release build (not supported in Expo Go).'
        : code === 'google_sign_in_not_configured' ? 'Google sign-in needs the app client ID in its build configuration.'
        : code.toLowerCase().includes('cancel') ? ''
        : 'Google sign-in could not be completed. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRecoveryRequest() {
    setError(null);
    setRecoveryNotice('');
    setLoading(true);
    try {
      const result = await api.requestPasswordRecovery(email.trim());
      setRecoveryNotice(result.message);
    } catch (e) {
      setError(e instanceof ApiError && e.code === 'recovery_not_configured'
        ? 'Password recovery email is not configured on the server yet.'
        : 'Could not request recovery. Check the email address and try again.');
    } finally {
      setLoading(false);
    }
  }

  async function handleWizardNext() {
    if (!token) {
      setError('Please sign in again before adding an account.');
      return;
    }
    setError(null);

    const trimmedName = wizardName.trim();
    if (trimmedName.length < 1 || trimmedName.length > 80) {
      setError('Enter an account name between 1 and 80 characters.');
      return;
    }

    const normalizedAmt = wizardAmount.replace(/,/g, '').trim();
    if (!MONEY_RE.test(normalizedAmt)) {
      setError('Enter a valid amount (e.g. 0.00 or 1200.50), or tap Skip.');
      return;
    }
    const pesewas = Math.round(Number(normalizedAmt) * 100);
    if (!Number.isSafeInteger(pesewas) || pesewas < 0) {
      setError('Enter a valid non-negative opening balance.');
      return;
    }

    if (!wizardReqIds.current[wizardIdx]) {
      wizardReqIds.current[wizardIdx] = newRequestId();
    }

    const currentDef = activeQueue[wizardIdx];
    setLoading(true);
    try {
      await api.createAccount(token, {
        requestId: wizardReqIds.current[wizardIdx],
        name: trimmedName,
        kind: currentDef.kind,
        openingPesewas: pesewas,
        openingDate,
        accessNote: null,
      });
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setAddedAccounts((prev) => [...prev, { name: trimmedName, kind: currentDef.kind, pesewas }]);
      await refresh();
      startWizardAt(wizardIdx + 1);
    } catch (e) {
      setError(e instanceof ApiError ? friendlyAccountError(e.code) : 'Could not save account');
    } finally {
      setLoading(false);
    }
  }

  async function handleSingleCreate() {
    if (!token) {
      setError('Please sign in again before adding an account.');
      return;
    }
    setError(null);

    const trimmedName = accName.trim();
    if (trimmedName.length < 1 || trimmedName.length > 80) {
      setError('Enter an account name between 1 and 80 characters.');
      return;
    }

    const normalizedAmt = openingGHS.replace(/,/g, '').trim();
    if (!MONEY_RE.test(normalizedAmt)) {
      setError('Enter a valid amount (e.g. 0.00 or 1200.50).');
      return;
    }
    const pesewas = Math.round(Number(normalizedAmt) * 100);
    if (!Number.isSafeInteger(pesewas) || pesewas < 0) {
      setError('Enter a valid non-negative opening balance.');
      return;
    }

    setLoading(true);
    try {
      await api.createAccount(token, {
        requestId: singleReqId,
        name: trimmedName,
        kind: 'other',
        openingPesewas: pesewas,
        openingDate,
        accessNote: accessNote.trim() || null,
      });
      setAddedAccounts((prev) => [...prev, { name: trimmedName, kind: 'other', pesewas }]);
      await refresh();

      if (hasExistingAccounts && router.canGoBack()) {
        router.back();
      } else {
        setAccName('');
        setOpeningGHS('');
        setOpeningDate(new Date().toISOString().slice(0, 10));
        setAccessNote('');
        setSingleReqId(newRequestId());
        setStep('more');
      }
    } catch (e) {
      setError(e instanceof ApiError ? friendlyAccountError(e.code) : 'Could not save account');
    } finally {
      setLoading(false);
    }
  }

  if (step === 'welcome') {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 20) }]}>
        <View style={styles.brandRow}>
          <Image source={require('../../assets/images/icon.png')} style={styles.brandMark} />
          <Text style={[styles.brandName, { color: colors.ink }]}>Cashflow</Text>
        </View>

        <View style={{ gap: 10, marginTop: 24 }}>
          <Text style={[styles.heroHeadline, { color: colors.ink }]}>Know what is truly yours to spend.</Text>
          <Text style={[styles.heroSub, { color: colors.inkMuted }]}>
            One calm Ghanaian ledger for MoMo, bank, cash, and Susu. Set bills aside before you spend.
          </Text>
        </View>

        <View style={[styles.previewCard, { backgroundColor: colors.strongTop }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: '#C4D6CA' }}>Example ledger · Available</Text>
            <View style={{ backgroundColor: 'rgba(255,255,255,0.12)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 }}>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 11, color: '#E3B963' }}>GHS</Text>
            </View>
          </View>
          <Text style={{ fontFamily: fonts.display, fontSize: 36, color: '#FFFFFF', letterSpacing: -0.8, fontVariant: ['tabular-nums'] }}>
            GH₵ 2,840.00
          </Text>
          <View style={{ height: 1, backgroundColor: 'rgba(255,255,255,0.14)' }} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <View>
              <Text style={{ fontFamily: fonts.regular, fontSize: 11, color: '#B8C9BA' }}>Confirmed</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>GH₵ 4,100.00</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 11, color: '#B8C9BA' }}>Reserved bills</Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: '#E3B963', fontVariant: ['tabular-nums'] }}>-GH₵ 1,260.00</Text>
            </View>
          </View>
        </View>

        <View style={{ flex: 1 }} />
        <View style={{ gap: 10 }}>
          <PrimaryButton label="Get started" icon="arrow-forward" onPress={() => setStep('goal')} />
          <SecondaryButton
            label="I already have an account"
            icon="mail"
            onPress={() => {
              setAuthMode('login');
              setStep('auth');
            }}
          />
        </View>
      </View>
    );
  }

  if (step === 'goal') {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <ProgressHeader progress={0.2} onBack={() => setStep('welcome')} />

        <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} style={{ gap: 8, marginTop: 22 }}>
          <Text style={[styles.stepTitle, { color: colors.ink }]}>What brings you to Cashflow?</Text>
          <Text style={[styles.stepSub, { color: colors.inkMuted }]}>Pick your main focus so we keep setup simple.</Text>
        </Animated.View>

        <View style={{ gap: 10, marginTop: 20 }}>
          {GOALS.map((g) => {
            const active = selectedGoal === g.id;
            return (
              <PressScale
                key={g.id}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setSelectedGoal(g.id);
                }}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: active ? colors.incomeSoft : colors.surface,
                    borderColor: active ? colors.income : colors.border,
                  },
                ]}
              >
                <View style={[styles.optIcon, { backgroundColor: active ? colors.income : colors.soft }]}>
                  <MaterialIcons name={g.icon} size={20} color={active ? '#FFFFFF' : colors.ink} />
                </View>
                <Text style={{ flex: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>{g.label}</Text>
                {active ? <MaterialIcons name="check-circle" size={20} color={colors.income} /> : null}
              </PressScale>
            );
          })}
        </View>

        <View style={{ flex: 1 }} />
        <PrimaryButton label="Continue" icon="arrow-forward" onPress={() => setStep('pick-accounts')} />
      </View>
    );
  }

  if (step === 'pick-accounts') {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <ProgressHeader progress={0.4} onBack={() => setStep('goal')} />

        <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} style={{ gap: 8, marginTop: 22 }}>
          <Text style={[styles.stepTitle, { color: colors.ink }]}>Which accounts do you use?</Text>
          <Text style={[styles.stepSub, { color: colors.inkMuted }]}>Select all that apply. You can add custom ones later.</Text>
        </Animated.View>

        <View style={{ gap: 10, marginTop: 20 }}>
          {STANDARD_ACCOUNTS.map((acc) => {
            const active = selectedKinds.includes(acc.kind);
            return (
              <PressScale
                key={acc.kind}
                onPress={() => toggleKind(acc.kind)}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: active ? colors.incomeSoft : colors.surface,
                    borderColor: active ? colors.income : colors.border,
                  },
                ]}
              >
                <View style={[styles.optIcon, { backgroundColor: active ? colors.income : colors.soft }]}>
                  <MaterialIcons name={acc.icon} size={20} color={active ? '#FFFFFF' : colors.ink} />
                </View>
                <Text style={{ flex: 1, fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>{acc.title}</Text>
                <MaterialIcons
                  name={active ? 'check-box' : 'check-box-outline-blank'}
                  size={22}
                  color={active ? colors.income : colors.inkSubtle}
                />
              </PressScale>
            );
          })}
        </View>

        <View style={{ flex: 1 }} />
        <PrimaryButton
          label="Continue"
          icon="arrow-forward"
          disabled={selectedKinds.length === 0}
          onPress={() => {
            if (token) {
              wizardReqIds.current = {};
              startWizardAt(0);
            } else {
              setAuthMode('register');
              setStep('auth');
            }
          }}
        />
      </View>
    );
  }

  if (step === 'auth') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollRoot, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
        >
          <ProgressHeader
            progress={authMode === 'login' ? 0.5 : 0.6}
            onBack={() => {
              setError(null);
              setStep(authMode === 'login' ? 'welcome' : 'pick-accounts');
            }}
          />

          <View style={{ gap: 6, marginTop: 20 }}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>
              {authMode === 'register' ? 'Save your progress' : 'Welcome back'}
            </Text>
            <Text style={[styles.stepSub, { color: colors.inkMuted }]}>
              {authMode === 'register' ? 'Create your private Neon ledger.' : 'Sign in to restore your accounts.'}
            </Text>
          </View>

          <View style={{ gap: 12, marginTop: 18 }}>
            {authMode === 'register' ? (
              <SurfaceCard style={styles.fieldBox}>
                <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>Your name</Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Joseph Stanley"
                  placeholderTextColor={colors.inkSubtle}
                  style={[styles.input, { color: colors.ink }]}
                />
              </SurfaceCard>
            ) : null}

            <SurfaceCard style={styles.fieldBox}>
              <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>Email address</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={colors.inkSubtle}
                style={[styles.input, { color: colors.ink }]}
              />
            </SurfaceCard>

            <SurfaceCard style={styles.fieldBox}>
              <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>Password (8+ characters)</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="••••••••"
                placeholderTextColor={colors.inkSubtle}
                style={[styles.input, { color: colors.ink }]}
              />
            </SurfaceCard>
          </View>

          {error ? (
            <View style={[styles.banner, { backgroundColor: colors.expenseSoft }]}>
              <MaterialIcons name="info" size={18} color={colors.expense} />
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
            </View>
          ) : null}

          <View style={{ marginTop: 24, gap: 10 }}>
            <PrimaryButton label={authMode === 'register' ? 'Continue' : 'Sign in'} loading={loading} onPress={handleAuth} />
            <SecondaryButton label="Continue with Google" icon="account-circle" onPress={() => void handleGoogleSignIn()} />
            {authMode === 'login' ? (
              <PressScale onPress={() => void handleRecoveryRequest()} disabled={loading} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: colors.strong, fontFamily: fonts.semiBold }}>Forgot password? Send recovery email</Text>
              </PressScale>
            ) : null}
            {!!recoveryNotice && <Text accessibilityLiveRegion="polite" style={{ color: colors.income, textAlign: 'center' }}>{recoveryNotice}</Text>}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'wizard') {
    const current = activeQueue[wizardIdx];
    const progress = 0.65 + (0.3 * (wizardIdx + 1)) / Math.max(activeQueue.length, 1);

    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.scrollRoot, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
        >
          <ProgressHeader
            progress={progress}
            onBack={() => {
              if (wizardIdx > 0) startWizardAt(wizardIdx - 1);
              else setStep('pick-accounts');
            }}
          />

          <View style={{ gap: 6, marginTop: 20 }}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>{current.title}</Text>
            <Text style={[styles.stepSub, { color: colors.inkMuted }]}>
              Account {wizardIdx + 1} of {activeQueue.length} · Opening balance
            </Text>
          </View>

          <View style={{ gap: 12, marginTop: 18 }}>
            <SurfaceCard style={styles.fieldBox}>
              <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>{current.nameLabel}</Text>
              <TextInput
                value={wizardName}
                onChangeText={setWizardName}
                maxLength={80}
                placeholder={current.placeholder}
                placeholderTextColor={colors.inkSubtle}
                style={[styles.input, { color: colors.ink }]}
              />
            </SurfaceCard>

            <SurfaceCard style={{ ...styles.fieldBox, borderColor: colors.strong, borderWidth: 1.5 }}>
              <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Opening balance</Text>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.inkMuted }}>GH₵</Text>
                <TextInput
                  value={wizardAmount}
                  onChangeText={setWizardAmount}
                  keyboardType="decimal-pad"
                  placeholder="0.00"
                  placeholderTextColor={colors.inkSubtle}
                  style={[styles.amountInput, { color: colors.ink, flex: 1 }]}
                />
              </View>
            </SurfaceCard>
            <CalendarDateField label="Opening balance date" value={openingDate} onChange={setOpeningDate} />
          </View>

          {error ? (
            <View style={[styles.banner, { backgroundColor: colors.expenseSoft }]}>
              <MaterialIcons name="error-outline" size={18} color={colors.expense} />
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
            </View>
          ) : null}

          <View style={{ flex: 1 }} />
          <View style={{ gap: 10, marginTop: 24 }}>
            <PrimaryButton label="Next" icon="arrow-forward" loading={loading} onPress={handleWizardNext} />
            <SecondaryButton label={`Skip ${current.title}`} onPress={() => startWizardAt(wizardIdx + 1)} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'more') {
    return (
      <View style={[styles.root, { backgroundColor: colors.canvas, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}>
        <ProgressHeader progress={1} onBack={() => startWizardAt(activeQueue.length - 1)} />

        <View style={{ gap: 6, marginTop: 20 }}>
          <Text style={[styles.stepTitle, { color: colors.ink }]}>You&apos;re all set</Text>
          <Text style={[styles.stepSub, { color: colors.inkMuted }]}>Review your opening accounts or add another.</Text>
        </View>

        <View style={{ gap: 12, marginTop: 18 }}>
          {addedAccounts.length === 0 ? (
            <SurfaceCard style={{ padding: 18 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.inkMuted }}>
                No accounts added yet. Add at least one account so Cashflow can track your balances.
              </Text>
            </SurfaceCard>
          ) : (
            <SurfaceCard>
              {addedAccounts.map((a, idx) => (
                <View key={`${a.name}-${idx}`}>
                  <View style={styles.summaryRow}>
                    <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>{a.name}</Text>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>
                      {formatGHS(a.pesewas)}
                    </Text>
                  </View>
                  {idx < addedAccounts.length - 1 ? <View style={{ height: 1, backgroundColor: colors.divider }} /> : null}
                </View>
              ))}
            </SurfaceCard>
          )}
        </View>

        <View style={{ flex: 1 }} />
        <View style={{ gap: 10 }}>
          <SecondaryButton
            label="Add another account"
            icon="add"
            onPress={() => {
              setError(null);
              setSingleReqId(newRequestId());
              setStep('single-add');
            }}
          />
          <PrimaryButton
            label="Finish setup"
            icon="check"
            disabled={addedAccounts.length === 0}
            onPress={() => router.replace('/')}
          />
        </View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scrollRoot, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24) }]}
      >
        <ModalHeader
          title="Add account"
          subtitle="Track another balance"
          onBack={() => {
            if (hasExistingAccounts && router.canGoBack()) {
              router.back();
            } else {
              setStep('more');
            }
          }}
        />

        <View style={{ gap: 12, marginTop: 18 }}>
          <SurfaceCard style={styles.fieldBox}>
            <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>Account name</Text>
            <TextInput
              value={accName}
              onChangeText={setAccName}
              maxLength={80}
              placeholder="e.g. Susu or Fidelity Bank"
              placeholderTextColor={colors.inkSubtle}
              style={[styles.input, { color: colors.ink }]}
            />
          </SurfaceCard>

          <SurfaceCard style={{ ...styles.fieldBox, borderColor: colors.strong, borderWidth: 1.5 }}>
            <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Opening balance</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.inkMuted }}>GH₵</Text>
              <TextInput
                value={openingGHS}
                onChangeText={setOpeningGHS}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={colors.inkSubtle}
                style={[styles.amountInput, { color: colors.ink, flex: 1 }]}
              />
            </View>
          </SurfaceCard>

          <CalendarDateField label="Opening balance date" value={openingDate} onChange={setOpeningDate} />
          <SurfaceCard style={styles.fieldBox}>
            <Text style={[styles.fieldLabel, { color: colors.inkSubtle }]}>Access note (optional)</Text>
            <TextInput
              value={accessNote}
              onChangeText={setAccessNote}
              maxLength={120}
              placeholder="e.g. Payout every Friday · Access varies"
              placeholderTextColor={colors.inkSubtle}
              style={[styles.input, { color: colors.ink }]}
            />
          </SurfaceCard>
        </View>

        {error ? (
          <View style={[styles.banner, { backgroundColor: colors.expenseSoft }]}>
            <MaterialIcons name="error-outline" size={18} color={colors.expense} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 24 }}>
          <PrimaryButton label="Save account" loading={loading} onPress={handleSingleCreate} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 20 },
  scrollRoot: { flexGrow: 1, paddingHorizontal: 20 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 42, height: 42, borderRadius: 12 },
  brandName: { fontFamily: fonts.bold, fontSize: 18 },
  heroHeadline: { fontFamily: fonts.display, fontSize: 38, lineHeight: 42, letterSpacing: -0.9 },
  heroSub: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 },
  previewCard: { borderRadius: 22, padding: 20, gap: 12, marginTop: 22 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  backCircle: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progTrack: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  progFill: { height: '100%', borderRadius: 4 },
  stepTitle: { fontFamily: fonts.bold, fontSize: 26, letterSpacing: -0.6 },
  stepSub: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, minHeight: 62 },
  optIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  fieldBox: { padding: 16, gap: 4 },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 12 },
  input: { fontFamily: fonts.semiBold, fontSize: 16, paddingVertical: 4 },
  amountInput: { fontFamily: fonts.bold, fontSize: 32, paddingVertical: 4, fontVariant: ['tabular-nums'] },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, marginTop: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
});
