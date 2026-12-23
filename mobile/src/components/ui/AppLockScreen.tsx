import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PrimaryButton, SecondaryButton } from '@/components/ui/CraftedPrimitives';
import {
  authenticateBiometric,
  clearAppLock,
  getAppLockRecord,
  getBiometricSupport,
  setPinLock,
  verifyPinLock,
  type BiometricSupport,
} from '@/data/app-lock';
import { fonts, type ThemeColors } from '@/theme/tokens';

const PIN_LENGTH = 4;
const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
];

function PinDots({
  length,
  filled,
  error,
  colors,
}: {
  length: number;
  filled: number;
  error: boolean;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.dotsRow} accessibilityLabel={`${filled} of ${length} digits entered`}>
      {Array.from({ length }).map((_, idx) => {
        const active = idx < filled;
        return (
          <View
            key={idx}
            style={[
              styles.dot,
              {
                borderColor: error ? colors.expense : active ? colors.income : colors.border,
                backgroundColor: error ? colors.expense : active ? colors.income : 'transparent',
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function PinKeypad({
  onDigit,
  onBackspace,
  leftAction,
  disabled,
  colors,
}: {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  leftAction?: React.ReactNode;
  disabled?: boolean;
  colors: ThemeColors;
}) {
  return (
    <View style={styles.keypad}>
      {KEYPAD_ROWS.map((row) => (
        <View key={row.join('')} style={styles.keypadRow}>
          {row.map((digit) => (
            <Pressable
              key={digit}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={digit}
              onPress={() => {
                void Haptics.selectionAsync();
                onDigit(digit);
              }}
              style={({ pressed }) => [
                styles.keyBtn,
                {
                  backgroundColor: pressed ? colors.soft : colors.surface,
                  borderColor: colors.border,
                  opacity: disabled ? 0.45 : 1,
                },
              ]}
            >
              <Text style={[styles.keyDigit, { color: colors.ink }]}>{digit}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      <View style={styles.keypadRow}>
        <View style={styles.keySlot}>{leftAction}</View>
        <Pressable
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="0"
          onPress={() => {
            void Haptics.selectionAsync();
            onDigit('0');
          }}
          style={({ pressed }) => [
            styles.keyBtn,
            {
              backgroundColor: pressed ? colors.soft : colors.surface,
              borderColor: colors.border,
              opacity: disabled ? 0.45 : 1,
            },
          ]}
        >
          <Text style={[styles.keyDigit, { color: colors.ink }]}>0</Text>
        </Pressable>
        <Pressable
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel="Delete digit"
          onPress={() => {
            void Haptics.selectionAsync();
            onBackspace();
          }}
          style={({ pressed }) => [
            styles.keySlotBtn,
            { opacity: disabled ? 0.45 : pressed ? 0.65 : 1 },
          ]}
        >
          <MaterialIcons name="backspace" size={24} color={colors.inkMuted} />
        </Pressable>
      </View>
    </View>
  );
}

export function AppLockScreen({
  userId,
  displayName,
  email,
  biometricsEnabled,
  autoPrompt = false,
  colors,
  onUnlock,
  onForgotPinSignOut,
}: {
  userId: string;
  displayName?: string;
  email?: string;
  biometricsEnabled: boolean;
  autoPrompt?: boolean;
  colors: ThemeColors;
  onUnlock: () => void;
  onForgotPinSignOut: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [bioSupport, setBioSupport] = useState<BiometricSupport>({ available: false, enrolled: false, label: 'Biometrics' });
  const [bioChecked, setBioChecked] = useState(false);
  const [unlockMethod, setUnlockMethod] = useState<'biometric' | 'pin'>('biometric');
  const hasAutoPromptedRef = useRef(false);

  const triggerBiometric = useCallback(async () => {
    if (busy || lockoutSeconds > 0) return;
    setError(null);
    setBusy(true);
    try {
      const ok = await authenticateBiometric('Sign in to Cashflow');
      if (ok) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onUnlock();
      } else {
        setError('Biometric sign-in cancelled. Tap below to try again or use your PIN.');
      }
    } finally {
      setBusy(false);
    }
  }, [busy, lockoutSeconds, onUnlock]);

  useEffect(() => {
    let active = true;
    void Promise.all([getBiometricSupport(), getAppLockRecord(userId)]).then(([support, record]) => {
      if (!active) return;
      if (record?.lockoutUntil && record.lockoutUntil > Date.now()) {
        setLockoutSeconds(Math.ceil((record.lockoutUntil - Date.now()) / 1000));
      }
      setBioSupport(support);
      if (!biometricsEnabled || !support.available || !support.enrolled) {
        setUnlockMethod('pin');
      }
      setBioChecked(true);
    });
    const backSub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      active = false;
      backSub.remove();
    };
  }, [userId, biometricsEnabled]);

  useEffect(() => {
    if (
      !autoPrompt ||
      !bioChecked ||
      hasAutoPromptedRef.current ||
      !biometricsEnabled ||
      !bioSupport.available ||
      !bioSupport.enrolled ||
      lockoutSeconds > 0 ||
      unlockMethod !== 'biometric'
    ) {
      return;
    }
    hasAutoPromptedRef.current = true;
    void triggerBiometric();
  }, [autoPrompt, bioChecked, biometricsEnabled, bioSupport.available, bioSupport.enrolled, lockoutSeconds, unlockMethod, triggerBiometric]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockoutSeconds]);

  async function submitPin(nextPin: string) {
    if (busy || lockoutSeconds > 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await verifyPinLock(userId, nextPin);
      if (res.ok) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setPin('');
        onUnlock();
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPin('');
        if (res.lockoutSeconds > 0) {
          setLockoutSeconds(res.lockoutSeconds);
          setError(`Too many attempts. Try again in ${res.lockoutSeconds}s.`);
        } else {
          setError(`Incorrect PIN. ${res.remainingAttempts} ${res.remainingAttempts === 1 ? 'attempt' : 'attempts'} left.`);
        }
      }
    } finally {
      setBusy(false);
    }
  }

  function handleDigit(digit: string) {
    if (busy || lockoutSeconds > 0 || pin.length >= PIN_LENGTH) return;
    setError(null);
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === PIN_LENGTH) {
      void submitPin(next);
    }
  }

  const canUseBiometric = biometricsEnabled && bioSupport.available && bioSupport.enrolled;
  const showBiometricHero = !bioChecked || (canUseBiometric && unlockMethod === 'biometric');

  return (
    <View
      style={[
        styles.lockOverlay,
        {
          backgroundColor: colors.canvas,
          paddingTop: insets.top + 20,
          paddingBottom: Math.max(insets.bottom, 24),
        },
      ]}
    >
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.lockScroll}
      >
        <View style={styles.lockHeader}>
          <Image
            source={require('../../../assets/images/icon.png')}
            style={styles.lockLogo}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <Text accessibilityRole="header" style={[styles.lockTitle, { color: colors.ink }]}>
            {displayName ? `Welcome back, ${displayName}` : 'Welcome back'}
          </Text>
          <Text style={[styles.lockSub, { color: colors.inkMuted }]}>
            {email || 'Verify your identity to view your accounts'}
          </Text>
        </View>

        {showBiometricHero ? (
          <View style={styles.biometricHero}>
            <View style={[styles.biometricBadge, { backgroundColor: colors.incomeSoft, borderColor: colors.border }]}>
              <MaterialIcons name="fingerprint" size={44} color={colors.income} />
            </View>
            <Text style={[styles.lockStatus, { color: error ? colors.expense : colors.inkMuted }]}>
              {lockoutSeconds > 0
                ? `Too many attempts. Try again in ${lockoutSeconds}s.`
                : error || `Tap below to unlock with ${bioSupport.label.toLowerCase()}`}
            </Text>
            <View style={styles.biometricActions}>
              <PrimaryButton
                label="Sign in with biometrics"
                icon="fingerprint"
                loading={busy}
                disabled={lockoutSeconds > 0 || !bioChecked}
                onPress={() => void triggerBiometric()}
              />
              <SecondaryButton
                label="Use 4-digit PIN instead"
                icon="pin"
                disabled={busy}
                onPress={() => {
                  setError(null);
                  setPin('');
                  setUnlockMethod('pin');
                }}
              />
            </View>
          </View>
        ) : (
          <>
            <View style={styles.lockCenter}>
              <PinDots length={PIN_LENGTH} filled={pin.length} error={Boolean(error)} colors={colors} />
              <Text accessibilityLiveRegion="polite" style={[styles.lockStatus, { color: error ? colors.expense : colors.inkMuted }]}>
                {lockoutSeconds > 0
                  ? `Too many attempts. Try again in ${lockoutSeconds}s.`
                  : error || 'Enter your 4-digit PIN'}
              </Text>
            </View>

            <PinKeypad
              onDigit={handleDigit}
              onBackspace={() => {
                if (!busy && lockoutSeconds === 0) setPin((p) => p.slice(0, -1));
              }}
              disabled={busy || lockoutSeconds > 0}
              colors={colors}
              leftAction={
                canUseBiometric ? (
                  <Pressable
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={`Sign in with ${bioSupport.label}`}
                    onPress={() => {
                      setError(null);
                      setUnlockMethod('biometric');
                      void triggerBiometric();
                    }}
                    style={({ pressed }) => [
                      styles.keySlotBtn,
                      { opacity: pressed ? 0.65 : 1 },
                    ]}
                  >
                    <MaterialIcons name="fingerprint" size={28} color={colors.income} />
                  </Pressable>
                ) : null
              }
            />
          </>
        )}

        <Pressable
          onPress={onForgotPinSignOut}
          accessibilityRole="button"
          style={styles.forgotBtn}
        >
          <Text style={[styles.forgotText, { color: colors.inkMuted }]}>
            Forgot PIN? Sign out and use password
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

type SetupStage = 'verify-current' | 'enter-new' | 'confirm-new';

export function PinSetupModal({
  visible,
  mode,
  userId,
  biometricsEnabled,
  colors,
  onClose,
  onSaved,
}: {
  visible: boolean;
  mode: 'setup' | 'change' | 'disable';
  userId: string;
  biometricsEnabled: boolean;
  colors: ThemeColors;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [stage, setStage] = useState<SetupStage>(() => (mode === 'setup' ? 'enter-new' : 'verify-current'));
  const [pin, setPin] = useState('');
  const [firstPin, setFirstPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const title =
    stage === 'verify-current'
      ? mode === 'disable'
        ? 'Turn off PIN lock'
        : 'Enter current PIN'
      : stage === 'enter-new'
        ? 'Create a 4-digit PIN'
        : 'Confirm your PIN';

  const subtitle =
    stage === 'verify-current'
      ? 'Verify your current PIN to continue'
      : stage === 'enter-new'
        ? 'Used to unlock Cashflow on this phone'
        : 'Re-enter the same 4 digits';

  async function handleComplete(nextPin: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (stage === 'verify-current') {
        const res = await verifyPinLock(userId, nextPin);
        if (!res.ok) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
          setPin('');
          setError(
            res.lockoutSeconds > 0
              ? `Too many attempts. Try again in ${res.lockoutSeconds}s.`
              : `Incorrect PIN. ${res.remainingAttempts} left.`
          );
          return;
        }
        if (mode === 'disable') {
          await clearAppLock(userId);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          onSaved();
          return;
        }
        setPin('');
        setStage('enter-new');
        return;
      }

      if (stage === 'enter-new') {
        setFirstPin(nextPin);
        setPin('');
        setStage('confirm-new');
        return;
      }

      if (nextPin !== firstPin) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPin('');
        setFirstPin('');
        setStage('enter-new');
        setError('PINs did not match. Try again.');
        return;
      }

      await setPinLock(userId, nextPin, biometricsEnabled);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved();
    } finally {
      setBusy(false);
    }
  }

  function handleDigit(digit: string) {
    if (busy || pin.length >= PIN_LENGTH) return;
    setError(null);
    const next = `${pin}${digit}`;
    setPin(next);
    if (next.length === PIN_LENGTH) {
      void handleComplete(next);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalCard, { backgroundColor: colors.canvas, borderColor: colors.border }]}>
          <View style={styles.modalTopRow}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={[styles.modalTitle, { color: colors.ink }]}>
                {title}
              </Text>
              <Text style={[styles.modalSub, { color: colors.inkMuted }]}>{subtitle}</Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
              style={[styles.closeBtn, { backgroundColor: colors.soft }]}
            >
              <MaterialIcons name="close" size={20} color={colors.ink} />
            </Pressable>
          </View>

          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 8 }}>
            <PinDots length={PIN_LENGTH} filled={pin.length} error={Boolean(error)} colors={colors} />
            {error ? (
              <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.expense }}>
                {error}
              </Text>
            ) : null}
          </View>

          <PinKeypad
            onDigit={handleDigit}
            onBackspace={() => {
              if (!busy) setPin((p) => p.slice(0, -1));
            }}
            disabled={busy}
            colors={colors}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  lockOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9,
  },
  lockScroll: {
    flexGrow: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 24,
    gap: 18,
  },
  lockHeader: {
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  lockLogo: {
    width: 52,
    height: 52,
    borderRadius: 15,
  },
  lockTitle: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    letterSpacing: -0.4,
  },
  lockSub: {
    fontFamily: fonts.regular,
    fontSize: 14,
    textAlign: 'center',
  },
  lockCenter: {
    alignItems: 'center',
    gap: 12,
  },
  biometricHero: {
    width: '100%',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 12,
  },
  biometricBadge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricActions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  lockStatus: {
    fontFamily: fonts.medium,
    fontSize: 13,
    textAlign: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 16,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
  },
  keypad: {
    width: '100%',
    maxWidth: 280,
    gap: 12,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  keyBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyDigit: {
    fontFamily: fonts.semiBold,
    fontSize: 24,
  },
  keySlot: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keySlotBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  forgotText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    textDecorationLine: 'underline',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 20, 15, 0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    alignItems: 'center',
  },
  modalTopRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 18,
  },
  modalSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: 2,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
