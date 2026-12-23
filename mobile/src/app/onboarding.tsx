import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConfettiCannon from 'react-native-confetti-cannon';
import Svg, { Path } from 'react-native-svg';
import { CalendarDateField } from '@/components/ui/CalendarDateField';
import { PinSetupModal } from '@/components/ui/AppLockScreen';
import { ModalHeader, PressScale, PrimaryButton, SecondaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { AnimatedCheckmark } from '@/components/ui/MotionPrimitives';
import { WelcomeHeroIllustration } from '@/components/ui/WelcomeHeroIllustration';
import { api, ApiError } from '@/data/api';
import { clearAppLock, getBiometricSupport, type BiometricSupport } from '@/data/app-lock';
import {
  addCustomCategory,
  getCategories,
  saveCategories,
  saveOnboardingCheckpoint,
  type CategoryItem,
  type OnboardingCheckpoint,
} from '@/data/cache';
import { getGoogleIdToken } from '@/data/google-auth';
import { useSession } from '@/data/session';
import { fonts, formatGHS, newRequestId, type ThemePreference } from '@/theme/tokens';

type Step = 'welcome' | 'goal' | 'pick-accounts' | 'auth' | 'wizard' | 'categories' | 'more' | 'single-add';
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

const THEME_CYCLE: ThemePreference[] = ['system', 'light', 'dark'];
const THEME_META: Record<ThemePreference, { label: string; icon: keyof typeof MaterialIcons.glyphMap }> = {
  system: { label: 'Auto', icon: 'brightness-auto' },
  light: { label: 'Light', icon: 'light-mode' },
  dark: { label: 'Dark', icon: 'dark-mode' },
};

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
      <View style={[styles.progBadge, { backgroundColor: colors.soft }]}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.inkMuted, fontVariant: ['tabular-nums'] }}>
          {Math.round(progress * 100)}%
        </Text>
      </View>
    </View>
  );
}

function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  inputRef,
  onSubmitEditing,
  returnKeyType = 'next',
  keyboardType,
  autoCapitalize,
  autoComplete,
  textContentType,
  secureTextEntry,
  maxLength,
  rightSlot,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  inputRef?: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  onSubmitEditing?: () => void;
  returnKeyType?: 'done' | 'next' | 'go' | 'send';
  keyboardType?: 'default' | 'email-address' | 'decimal-pad';
  autoCapitalize?: 'none' | 'sentences' | 'words';
  autoComplete?: 'name' | 'email' | 'password' | 'new-password' | 'off';
  textContentType?: 'name' | 'emailAddress' | 'password' | 'newPassword' | 'none';
  secureTextEntry?: boolean;
  maxLength?: number;
  rightSlot?: React.ReactNode;
}) {
  const { colors } = useSession();
  const [focused, setFocused] = useState(false);

  return (
    <SurfaceCard
      style={{
        ...styles.fieldBox,
        borderColor: focused ? colors.strong : colors.border,
        borderWidth: focused ? 1.5 : 1,
      }}
    >
      <Text style={[styles.fieldLabel, { color: focused ? colors.strong : colors.inkSubtle }]}>{label}</Text>
      <View style={styles.fieldInputRow}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitEditing}
          returnKeyType={returnKeyType}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          textContentType={textContentType}
          secureTextEntry={secureTextEntry}
          maxLength={maxLength}
          placeholder={placeholder}
          placeholderTextColor={colors.inkSubtle}
          accessibilityLabel={label}
          style={[styles.input, { color: colors.ink, flex: 1 }]}
        />
        {rightSlot}
      </View>
    </SurfaceCard>
  );
}

function AmountField({
  label,
  value,
  onChangeText,
  inputRef,
  onSubmitEditing,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  inputRef?: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  onSubmitEditing?: () => void;
}) {
  const { colors } = useSession();
  const [focused, setFocused] = useState(false);

  return (
    <SurfaceCard
      style={{
        ...styles.fieldBox,
        borderColor: focused ? colors.strong : colors.border,
        borderWidth: focused ? 1.5 : 1,
      }}
    >
      <Text style={[styles.fieldLabel, { color: focused ? colors.strong : colors.inkMuted }]}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: colors.inkMuted }}>GH₵</Text>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmitEditing={onSubmitEditing}
          returnKeyType="done"
          keyboardType="decimal-pad"
          placeholder="0.00"
          placeholderTextColor={colors.inkSubtle}
          accessibilityLabel={label}
          style={[styles.amountInput, { color: colors.ink, flex: 1 }]}
        />
      </View>
    </SurfaceCard>
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const { resume } = useLocalSearchParams<{ resume?: string }>();
  const resumeStep: OnboardingCheckpoint | null =
    resume === 'wizard' || resume === 'categories' || resume === 'more' ? resume : null;
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const reduced = useReducedMotion();
  const {
    colors,
    themeMode,
    themePreference,
    setThemePreference,
    signInWithToken,
    token,
    user,
    summary,
    refresh,
    hasPinLock,
    biometricsEnabled,
    refreshLockState,
    startTour,
  } = useSession();
  const [bioSupport, setBioSupport] = useState<BiometricSupport>({ available: false, enrolled: false, label: 'Biometrics' });
  const [showPinSetup, setShowPinSetup] = useState(false);

  useEffect(() => {
    void getBiometricSupport().then(setBioSupport).catch(() => {});
  }, []);
  const themeBtnRef = useRef<React.ComponentRef<typeof View>>(null);
  const [legalSheet, setLegalSheet] = useState<'privacy' | 'terms' | null>(null);
  const isCompact = screenHeight < 680 || screenWidth > screenHeight;

  const hasExistingAccounts = (summary?.accounts.length ?? 0) > 0;
  const [step, setStep] = useState<Step>(() => {
    if (!token) return 'welcome';
    if (resumeStep && user) return resumeStep;
    return hasExistingAccounts ? 'single-add' : 'wizard';
  });

  function cycleThemePreference() {
    const nextIdx = (THEME_CYCLE.indexOf(themePreference) + 1) % THEME_CYCLE.length;
    const nextPref = THEME_CYCLE[nextIdx];
    void Haptics.selectionAsync();
    if (!reduced && themeBtnRef.current?.measureInWindow) {
      themeBtnRef.current.measureInWindow((x, y, w, h) => {
        setThemePreference(nextPref, { x: x + w / 2, y: y + h / 2 });
      });
    } else {
      setThemePreference(nextPref);
    }
  }

  // Duolingo personalization state
  const [selectedGoal, setSelectedGoal] = useState('safe');
  const [selectedKinds, setSelectedKinds] = useState<StandardAccountKind[]>(() =>
    resumeStep === 'wizard' ? ['momo', 'cash'] : ['momo', 'bank', 'cash']
  );

  // Auth state
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');

  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const wizardAmountRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const singleAmountRef = useRef<React.ComponentRef<typeof TextInput>>(null);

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

  // Categories step state
  const [expenseCategories, setExpenseCategories] = useState<CategoryItem[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<CategoryItem[]>([]);
  const [newExpenseCat, setNewExpenseCat] = useState('');
  const [newIncomeCat, setNewIncomeCat] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (step !== 'categories') return;
    let cancelled = false;
    void Promise.all([
      getCategories('expense', user?.id),
      getCategories('income', user?.id),
    ]).then(([exp, inc]) => {
      if (cancelled) return;
      setExpenseCategories(exp.filter((c) => !c.archived));
      setIncomeCategories(inc.filter((c) => !c.archived));
    });
    return () => {
      cancelled = true;
    };
  }, [step, user?.id]);

  async function handleAddCategory(kind: 'expense' | 'income') {
    const raw = kind === 'expense' ? newExpenseCat : newIncomeCat;
    const trimmed = raw.trim();
    if (!trimmed) return;
    await addCustomCategory(kind, trimmed, false, user?.id);
    const refreshed = await getCategories(kind, user?.id);
    if (token) {
      void api.saveCategories(token, kind, refreshed).catch(() => {});
    }
    if (kind === 'expense') {
      setExpenseCategories(refreshed.filter((c) => !c.archived));
      setNewExpenseCat('');
    } else {
      setIncomeCategories(refreshed.filter((c) => !c.archived));
      setNewIncomeCat('');
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  async function handleRemoveCategory(kind: 'expense' | 'income', name: string) {
    void Haptics.selectionAsync();
    const all = await getCategories(kind, user?.id);
    const updatedList = all.filter((c) => c.name.toLowerCase() !== name.toLowerCase());
    await saveCategories(kind, updatedList, user?.id);
    if (token) {
      void api.saveCategories(token, kind, updatedList).catch(() => {});
    }
    if (kind === 'expense') {
      setExpenseCategories(updatedList.filter((c) => !c.archived));
    } else {
      setIncomeCategories(updatedList.filter((c) => !c.archived));
    }
  }

  async function handleSkipSetup() {
    await saveOnboardingCheckpoint(null, user?.id);
    router.replace('/');
  }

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
      void saveOnboardingCheckpoint('categories', user?.id);
      setStep('categories');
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
        void saveOnboardingCheckpoint('wizard', res.user.id);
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
        void saveOnboardingCheckpoint('wizard', res.user.id);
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
        void saveOnboardingCheckpoint('more', user?.id);
        setStep('more');
      }
    } catch (e) {
      setError(e instanceof ApiError ? friendlyAccountError(e.code) : 'Could not save account');
    } finally {
      setLoading(false);
    }
  }

  if (step === 'welcome') {
    const activeThemeMeta = THEME_META[themePreference];
    const themeBorder = themeMode === 'dark' ? '#2A5544' : colors.border;
    const staggerEase = Easing.bezier(0.22, 1, 0.36, 1);

    return (
      <View style={[styles.welcomeRoot, { backgroundColor: colors.canvas }]}>
        <ScrollView
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.welcomeScroll,
            {
              paddingTop: Math.max(insets.top, 24) + (isCompact ? 8 : 12),
              paddingBottom: insets.bottom > 0 ? insets.bottom + 16 : 72,
              gap: isCompact ? 10 : 14,
            },
          ]}
        >
          {/* Brand header + integrated theme selector */}
          <View style={styles.welcomeHeader}>
            <View style={styles.brandRow}>
              <Image
                source={require('../../assets/images/icon.png')}
                style={styles.brandMark}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text accessibilityRole="header" style={[styles.brandName, { color: colors.ink }]}>
                Cashflow
              </Text>
            </View>

            <View ref={themeBtnRef} collapsable={false}>
              <PressScale
                onPress={cycleThemePreference}
                accessibilityLabel={`Theme: ${activeThemeMeta.label}`}
                accessibilityHint="Double tap to switch between Auto, Light, and Dark appearance"
                style={[styles.themePill, { backgroundColor: colors.surface, borderColor: themeBorder }]}
              >
                <MaterialIcons name={activeThemeMeta.icon} size={16} color={colors.goldText} />
                <Text style={[styles.themePillText, { color: colors.ink }]}>{activeThemeMeta.label}</Text>
              </PressScale>
            </View>
          </View>

          {/* Hero illustration + headline + supporting copy */}
          <View style={[styles.welcomeCenter, isCompact && styles.welcomeCenterCompact]}>
            <Animated.View
              entering={reduced ? undefined : FadeIn.duration(340).easing(staggerEase)}
              style={styles.heroIllustrationWrap}
            >
              <WelcomeHeroIllustration compact={isCompact} />
            </Animated.View>

            <Animated.View
              entering={reduced ? undefined : FadeInDown.delay(70).duration(340).easing(staggerEase)}
              style={styles.welcomeCopy}
            >
              <Text
                accessibilityRole="header"
                style={[styles.heroHeadline, { color: colors.ink }, isCompact && styles.heroHeadlineCompact]}
              >
                Your money, in one clear view.
              </Text>
              <Text style={[styles.heroSub, { color: colors.inkMuted }]}>
                Track MoMo, bank and cash. Set aside bills and know what&apos;s safe to spend.
              </Text>
            </Animated.View>
          </View>

          {/* Primary + secondary actions + truthful privacy/terms footer */}
          <Animated.View
            entering={reduced ? undefined : FadeInDown.delay(130).duration(340).easing(staggerEase)}
            style={styles.welcomeActions}
          >
            <PrimaryButton
              label="Get started"
              icon="arrow-forward"
              accessibilityHint="Set up your accounts and preferences"
              onPress={() => setStep('goal')}
            />
            <SecondaryButton
              label="Log in"
              icon="login"
              accessibilityHint="Sign in to an existing Cashflow account"
              onPress={() => {
                setError(null);
                setShowEmailAuth(false);
                setAuthMode('login');
                setStep('auth');
              }}
            />

            <View style={styles.legalFooter}>
              <Text style={[styles.legalNote, { color: colors.inkSubtle }]}>
                Private manual ledger · No bank login or SMS access
              </Text>
              <View style={styles.legalLinksRow}>
                <PressScale
                  onPress={() => setLegalSheet('privacy')}
                  accessibilityLabel="Privacy Policy"
                  style={styles.legalLinkBtn}
                >
                  <Text style={[styles.legalLinkText, { color: colors.inkMuted }]}>Privacy</Text>
                </PressScale>
                <Text aria-hidden style={{ color: colors.inkSubtle, fontSize: 12 }}>·</Text>
                <PressScale
                  onPress={() => setLegalSheet('terms')}
                  accessibilityLabel="Terms of Use"
                  style={styles.legalLinkBtn}
                >
                  <Text style={[styles.legalLinkText, { color: colors.inkMuted }]}>Terms</Text>
                </PressScale>
              </View>
            </View>
          </Animated.View>
        </ScrollView>

        <Modal
          visible={legalSheet !== null}
          transparent
          animationType={reduced ? 'none' : 'fade'}
          onRequestClose={() => setLegalSheet(null)}
        >
          <View style={styles.legalModalBackdrop}>
            <SurfaceCard style={styles.legalModalCard}>
              <View style={styles.legalModalHeader}>
                <Text accessibilityRole="header" style={[styles.legalModalTitle, { color: colors.ink }]}>
                  {legalSheet === 'privacy' ? 'Privacy in Cashflow' : 'Terms of Use'}
                </Text>
                <PressScale
                  onPress={() => setLegalSheet(null)}
                  accessibilityLabel="Close"
                  style={[styles.legalCloseBtn, { backgroundColor: colors.soft }]}
                >
                  <MaterialIcons name="close" size={18} color={colors.ink} />
                </PressScale>
              </View>
              <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 10 }}>
                {legalSheet === 'privacy' ? (
                  <>
                    <Text style={[styles.legalBody, { color: colors.inkMuted }]}>
                      Cashflow is a private manual money tracker. It never connects to your bank, never reads your SMS messages, and never initiates payments or transfers.
                    </Text>
                    <Text style={[styles.legalBody, { color: colors.inkMuted }]}>
                      Balances, transactions, and planned bills are only recorded when you enter or confirm them. You can export your full ledger or delete your account and data at any time from Profile.
                    </Text>
                  </>
                ) : (
                  <>
                    <Text style={[styles.legalBody, { color: colors.inkMuted }]}>
                      Cashflow provides personal budgeting and record-keeping tools in Ghanaian Cedis (GH₵). It is not a bank, mobile money operator, or regulated financial institution.
                    </Text>
                    <Text style={[styles.legalBody, { color: colors.inkMuted }]}>
                      Available-to-spend figures are estimates derived from the confirmed balances and pending bills you record. Always verify actual balances with your provider before making payments.
                    </Text>
                  </>
                )}
              </ScrollView>
              <PrimaryButton label="Done" onPress={() => setLegalSheet(null)} />
            </SurfaceCard>
          </View>
        </Modal>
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
              setError(null);
              setShowEmailAuth(false);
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
              {authMode === 'register'
                ? 'Back up your accounts privately and sync across devices.'
                : 'Sign in to restore your accounts and balances.'}
            </Text>
          </View>

          <SurfaceCard style={styles.authHeroCard}>
            <PressScale
              onPress={() => void handleGoogleSignIn()}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              style={[
                styles.googleHeroBtn,
                {
                  backgroundColor: colors.strong,
                  borderColor: themeMode === 'dark' ? '#336D56' : colors.strong,
                  borderWidth: 1,
                  opacity: loading ? 0.72 : 1,
                },
              ]}
            >
              {loading && !showEmailAuth ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <View style={styles.googleBadge}>
                  <Svg width={16} height={16} viewBox="0 0 24 24">
                    <Path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <Path
                      fill="#34A853"
                      d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.22 1.18-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.19 7.23 24 12 24Z"
                    />
                    <Path
                      fill="#FBBC05"
                      d="M5.03 14.04A7.2 7.2 0 0 1 4.65 12c0-.71.13-1.4.38-2.04V6.82H1.03A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.03 5.18l4-3.14Z"
                    />
                    <Path
                      fill="#EA4335"
                      d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.23 0 3.05 2.81 1.03 6.82l4 3.14c.98-2.94 3.73-5.21 6.97-5.21Z"
                    />
                  </Svg>
                </View>
              )}
              <Text style={{ fontFamily: fonts.bold, fontSize: 16, color: '#FFFFFF' }}>
                Continue with Google
              </Text>
            </PressScale>
            <View style={styles.privacyRow}>
              <MaterialIcons name="lock-outline" size={14} color={colors.inkSubtle} />
              <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                Private records · We never access your bank or SMS.
              </Text>
            </View>
          </SurfaceCard>

          <View style={styles.orRow}>
            <View style={[styles.orLine, { backgroundColor: colors.divider }]} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: colors.inkSubtle }}>or use email</Text>
            <View style={[styles.orLine, { backgroundColor: colors.divider }]} />
          </View>

          {!showEmailAuth ? (
            <SecondaryButton
              label={authMode === 'register' ? 'Use email & password instead' : 'Sign in with email & password'}
              icon="mail"
              onPress={() => {
                setError(null);
                setShowEmailAuth(true);
              }}
            />
          ) : (
            <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} style={{ gap: 12 }}>
              {authMode === 'register' ? (
                <FormField
                  label="Your name"
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Joseph Stanley"
                  autoCapitalize="words"
                  autoComplete="name"
                  textContentType="name"
                  onSubmitEditing={() => emailRef.current?.focus()}
                />
              ) : null}

              <FormField
                label="Email address"
                inputRef={emailRef}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                placeholder="you@example.com"
                onSubmitEditing={() => passwordRef.current?.focus()}
              />

              <FormField
                label="Password (8+ characters)"
                inputRef={passwordRef}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete={authMode === 'register' ? 'new-password' : 'password'}
                textContentType={authMode === 'register' ? 'newPassword' : 'password'}
                placeholder="••••••••"
                returnKeyType="done"
                onSubmitEditing={handleAuth}
                rightSlot={
                  <PressScale
                    onPress={() => setShowPassword((prev) => !prev)}
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    style={styles.eyeBtn}
                  >
                    <MaterialIcons name={showPassword ? 'visibility-off' : 'visibility'} size={20} color={colors.inkSubtle} />
                  </PressScale>
                }
              />

              <PrimaryButton label={authMode === 'register' ? 'Create account' : 'Sign in with email'} loading={loading} onPress={handleAuth} />

              <View style={styles.authFooterLinks}>
                {authMode === 'login' ? (
                  <PressScale onPress={() => void handleRecoveryRequest()} disabled={loading} style={styles.textLinkBtn}>
                    <Text style={{ color: themeMode === 'dark' ? colors.income : colors.strong, fontFamily: fonts.semiBold, fontSize: 13 }}>
                      Forgot password? Send recovery email
                    </Text>
                  </PressScale>
                ) : null}
                <PressScale
                  onPress={() => {
                    setError(null);
                    setRecoveryNotice('');
                    setAuthMode((m) => (m === 'register' ? 'login' : 'register'));
                  }}
                  disabled={loading}
                  style={styles.textLinkBtn}
                >
                  <Text style={{ color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 13 }}>
                    {authMode === 'register' ? 'Already have an account? Sign in' : 'New to Cashflow? Create an account'}
                  </Text>
                </PressScale>
              </View>

              {!!recoveryNotice && (
                <View style={[styles.banner, { backgroundColor: colors.incomeSoft }]}>
                  <MaterialIcons name="mark-email-read" size={18} color={colors.income} />
                  <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.income, flex: 1 }}>
                    {recoveryNotice}
                  </Text>
                </View>
              )}
            </Animated.View>
          )}

          {error ? (
            <View accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: colors.expenseSoft }]}>
              <MaterialIcons name="info" size={18} color={colors.expense} />
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense, flex: 1 }}>{error}</Text>
            </View>
          ) : null}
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
            <FormField
              label={current.nameLabel}
              value={wizardName}
              onChangeText={setWizardName}
              maxLength={80}
              placeholder={current.placeholder}
              onSubmitEditing={() => wizardAmountRef.current?.focus()}
            />

            <AmountField
              label="Opening balance"
              inputRef={wizardAmountRef}
              value={wizardAmount}
              onChangeText={setWizardAmount}
              onSubmitEditing={handleWizardNext}
            />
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
            <PressScale
              onPress={() => void handleSkipSetup()}
              accessibilityLabel="Skip setup"
              style={styles.textLinkBtn}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.inkMuted }}>
                Skip setup
              </Text>
            </PressScale>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'categories') {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.scrollRoot,
            { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24), gap: 16 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <ProgressHeader progress={0.84} onBack={() => setStep('wizard')} />

          <Animated.View entering={reduced ? undefined : FadeIn.duration(180)} style={{ gap: 6, marginTop: 8 }}>
            <Text style={[styles.stepTitle, { color: colors.ink }]}>Tailor your categories</Text>
            <Text style={[styles.stepSub, { color: colors.inkMuted }]}>
              Add the expenses and income you use most so recording takes one tap.
            </Text>
          </Animated.View>

          <SurfaceCard style={styles.catCard}>
            <View style={styles.catCardHeader}>
              <View style={[styles.catBadge, { backgroundColor: colors.expenseSoft }]}>
                <MaterialIcons name="arrow-upward" size={16} color={colors.expense} />
              </View>
              <Text style={[styles.catSectionTitle, { color: colors.ink }]}>Expense categories</Text>
            </View>
            <View style={styles.chipWrap}>
              {expenseCategories.map((cat) => (
                <PressScale
                  key={`exp-${cat.name}`}
                  onPress={() => void handleRemoveCategory('expense', cat.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${cat.name}`}
                  style={[styles.catChip, { backgroundColor: colors.soft, borderColor: colors.border }]}
                >
                  <Text style={[styles.catChipText, { color: colors.ink }]}>{cat.name}</Text>
                  <MaterialIcons name="close" size={14} color={colors.inkMuted} />
                </PressScale>
              ))}
            </View>
            <View style={styles.catInputRow}>
              <TextInput
                value={newExpenseCat}
                onChangeText={setNewExpenseCat}
                placeholder="e.g. Fuel, Data, Church"
                placeholderTextColor={colors.inkSubtle}
                returnKeyType="done"
                onSubmitEditing={() => void handleAddCategory('expense')}
                accessibilityLabel="New expense category"
                style={[
                  styles.catInput,
                  { color: colors.ink, backgroundColor: colors.canvas, borderColor: colors.border },
                ]}
              />
              <PressScale
                onPress={() => void handleAddCategory('expense')}
                disabled={!newExpenseCat.trim()}
                accessibilityLabel="Add expense category"
                style={[
                  styles.catAddBtn,
                  {
                    backgroundColor: newExpenseCat.trim() ? colors.strong : colors.disabledBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.catAddBtnText,
                    { color: newExpenseCat.trim() ? '#FFFFFF' : colors.disabledText },
                  ]}
                >
                  Add
                </Text>
              </PressScale>
            </View>
          </SurfaceCard>

          <SurfaceCard style={styles.catCard}>
            <View style={styles.catCardHeader}>
              <View style={[styles.catBadge, { backgroundColor: colors.incomeSoft }]}>
                <MaterialIcons name="arrow-downward" size={16} color={colors.income} />
              </View>
              <Text style={[styles.catSectionTitle, { color: colors.ink }]}>Income categories</Text>
            </View>
            <View style={styles.chipWrap}>
              {incomeCategories.map((cat) => (
                <PressScale
                  key={`inc-${cat.name}`}
                  onPress={() => void handleRemoveCategory('income', cat.name)}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${cat.name}`}
                  style={[styles.catChip, { backgroundColor: colors.soft, borderColor: colors.border }]}
                >
                  <Text style={[styles.catChipText, { color: colors.ink }]}>{cat.name}</Text>
                  <MaterialIcons name="close" size={14} color={colors.inkMuted} />
                </PressScale>
              ))}
            </View>
            <View style={styles.catInputRow}>
              <TextInput
                value={newIncomeCat}
                onChangeText={setNewIncomeCat}
                placeholder="e.g. Salary, Freelance, Side hustle"
                placeholderTextColor={colors.inkSubtle}
                returnKeyType="done"
                onSubmitEditing={() => void handleAddCategory('income')}
                accessibilityLabel="New income category"
                style={[
                  styles.catInput,
                  { color: colors.ink, backgroundColor: colors.canvas, borderColor: colors.border },
                ]}
              />
              <PressScale
                onPress={() => void handleAddCategory('income')}
                disabled={!newIncomeCat.trim()}
                accessibilityLabel="Add income category"
                style={[
                  styles.catAddBtn,
                  {
                    backgroundColor: newIncomeCat.trim() ? colors.strong : colors.disabledBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.catAddBtnText,
                    { color: newIncomeCat.trim() ? '#FFFFFF' : colors.disabledText },
                  ]}
                >
                  Add
                </Text>
              </PressScale>
            </View>
          </SurfaceCard>

          <View style={{ flex: 1, minHeight: 8 }} />

          <View style={{ gap: 8 }}>
            <PrimaryButton
              label="Continue"
              icon="arrow-forward"
              onPress={() => {
                void Haptics.selectionAsync();
                void saveOnboardingCheckpoint('more', user?.id);
                setStep('more');
              }}
            />
            <PressScale
              onPress={() => void handleSkipSetup()}
              accessibilityLabel="Skip setup"
              style={styles.textLinkBtn}
            >
              <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.inkMuted }}>
                Skip setup
              </Text>
            </PressScale>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  if (step === 'more') {
    const lockActive = hasPinLock;
    const lockSubtitle = lockActive
      ? biometricsEnabled && bioSupport.available && bioSupport.enrolled
        ? `${bioSupport.label} and 4-digit PIN enabled`
        : '4-digit PIN enabled (biometrics active on supported devices)'
      : 'Unlock with fingerprint or 4-digit PIN instead of typing your password each time';

    return (
      <View style={{ flex: 1, backgroundColor: colors.canvas }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.scrollRoot,
            {
              flexGrow: 1,
              paddingTop: insets.top + 12,
              paddingBottom: Math.max(insets.bottom, 24),
            },
          ]}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
        <ProgressHeader progress={1} onBack={() => setStep('categories')} />

        <View style={{ gap: 10, marginTop: 22, alignItems: 'center' }}>
          <AnimatedCheckmark size={56} color={colors.income} bgColor={colors.incomeSoft} />
          <Text style={[styles.stepTitle, { color: colors.ink, textAlign: 'center' }]}>You&apos;re all set</Text>
          <Text style={[styles.stepSub, { color: colors.inkMuted, textAlign: 'center' }]}>
            Review your opening accounts or add another.
          </Text>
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

        <View style={{ flex: 1, minHeight: 20 }} />

        <View style={{ gap: 10 }}>
          <PressScale
            accessibilityRole="checkbox"
            accessibilityState={{ checked: lockActive }}
            accessibilityLabel="Sign in with biometrics & PIN"
            accessibilityHint={lockSubtitle}
            onPress={() => {
              if (!user) return;
              void Haptics.selectionAsync();
              if (lockActive) {
                void clearAppLock(user.id).then(() => refreshLockState());
              } else {
                setShowPinSetup(true);
              }
            }}
            style={[
              styles.optionRow,
              {
                backgroundColor: lockActive ? colors.incomeSoft : colors.surface,
                borderColor: lockActive ? colors.income : colors.border,
              },
            ]}
          >
            <View style={[styles.optIcon, { backgroundColor: lockActive ? colors.income : colors.soft }]}>
              <MaterialIcons name="fingerprint" size={20} color={lockActive ? '#FFFFFF' : colors.ink} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: colors.ink }}>
                Sign in with biometrics & PIN
              </Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, color: colors.inkMuted }}>
                {lockSubtitle}
              </Text>
            </View>
            <MaterialIcons
              name={lockActive ? 'check-box' : 'check-box-outline-blank'}
              size={22}
              color={lockActive ? colors.income : colors.inkSubtle}
            />
          </PressScale>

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
            onPress={() => {
              void saveOnboardingCheckpoint(null, user?.id).then(() => {
                startTour();
                router.replace('/');
              });
            }}
          />
          <PressScale
            onPress={() => void handleSkipSetup()}
            accessibilityLabel="Skip setup"
            style={styles.textLinkBtn}
          >
            <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.inkMuted }}>
              Skip setup
            </Text>
          </PressScale>
        </View>

        {showPinSetup && user ? (
          <PinSetupModal
            visible
            mode="setup"
            userId={user.id}
            biometricsEnabled={true}
            colors={colors}
            onClose={() => setShowPinSetup(false)}
            onSaved={() => {
              setShowPinSetup(false);
              void refreshLockState();
            }}
          />
        ) : null}
        </ScrollView>
        {!reduced ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="none">
            <ConfettiCannon
              count={90}
              origin={{ x: screenWidth / 2, y: -20 }}
              explosionSpeed={350}
              fallSpeed={3000}
              fadeOut
              colors={['#10B981', '#D99B38', '#FDE68A', '#38BDF8', '#F43F5E', '#A7F3D0']}
            />
          </View>
        ) : null}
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
          <FormField
            label="Account name"
            value={accName}
            onChangeText={setAccName}
            maxLength={80}
            placeholder="e.g. Susu or Fidelity Bank"
            onSubmitEditing={() => singleAmountRef.current?.focus()}
          />

          <AmountField
            label="Opening balance"
            inputRef={singleAmountRef}
            value={openingGHS}
            onChangeText={setOpeningGHS}
          />

          <CalendarDateField label="Opening balance date" value={openingDate} onChange={setOpeningDate} />
          <FormField
            label="Access note (optional)"
            value={accessNote}
            onChangeText={setAccessNote}
            maxLength={120}
            placeholder="e.g. Payout every Friday · Access varies"
            returnKeyType="done"
            onSubmitEditing={handleSingleCreate}
          />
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
  welcomeRoot: { flex: 1 },
  scrollRoot: { flexGrow: 1, paddingHorizontal: 20 },
  welcomeScroll: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 24 },
  welcomeHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 38, height: 38, borderRadius: 11 },
  brandName: { fontFamily: fonts.displayBold, fontSize: 23, letterSpacing: -0.3 },
  themePill: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  themePillText: { fontFamily: fonts.semiBold, fontSize: 13 },
  welcomeCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 22, paddingVertical: 8 },
  welcomeCenterCompact: { gap: 14, paddingVertical: 4 },
  heroIllustrationWrap: { width: '100%', alignItems: 'center' },
  welcomeCopy: { gap: 10, alignItems: 'center', maxWidth: 340 },
  heroHeadline: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.6, textAlign: 'center' },
  heroHeadlineCompact: { fontSize: 29, lineHeight: 34 },
  heroSub: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 310 },
  welcomeActions: { gap: 10 },
  legalFooter: { alignItems: 'center', gap: 2, marginTop: 4 },
  legalNote: { fontFamily: fonts.regular, fontSize: 12, textAlign: 'center' },
  legalLinksRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  legalLinkBtn: { minHeight: 44, minWidth: 44, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  legalLinkText: { fontFamily: fonts.semiBold, fontSize: 12, textDecorationLine: 'underline' },
  legalModalBackdrop: { flex: 1, backgroundColor: 'rgba(6, 20, 15, 0.62)', justifyContent: 'center', padding: 20 },
  legalModalCard: { padding: 20, gap: 14 },
  legalModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  legalModalTitle: { fontFamily: fonts.bold, fontSize: 18, flex: 1 },
  legalCloseBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  legalBody: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  backCircle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  progTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  progFill: { height: '100%', borderRadius: 3 },
  progBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  stepTitle: { fontFamily: fonts.bold, fontSize: 26, letterSpacing: -0.6 },
  stepSub: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, borderWidth: 1.5, minHeight: 62 },
  optIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  fieldBox: { paddingHorizontal: 16, paddingVertical: 14, gap: 4 },
  fieldLabel: { fontFamily: fonts.medium, fontSize: 12 },
  fieldInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { fontFamily: fonts.semiBold, fontSize: 16, paddingVertical: 4 },
  eyeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  amountInput: { fontFamily: fonts.bold, fontSize: 32, paddingVertical: 4, fontVariant: ['tabular-nums'] },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14, marginTop: 14 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  authHeroCard: { padding: 16, gap: 12, marginTop: 22 },
  googleHeroBtn: { height: 54, borderRadius: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  googleBadge: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  privacyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  authFooterLinks: { alignItems: 'center', gap: 4, marginTop: 4 },
  textLinkBtn: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  orRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 18 },
  orLine: { flex: 1, height: 1 },
  catCard: { padding: 16, gap: 12 },
  catCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  catBadge: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  catSectionTitle: { fontFamily: fonts.bold, fontSize: 15 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catChip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1 },
  catChipText: { fontFamily: fonts.medium, fontSize: 13 },
  catInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  catInput: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: fonts.medium,
    fontSize: 14,
  },
  catAddBtn: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catAddBtnText: { fontFamily: fonts.bold, fontSize: 14 },
});
