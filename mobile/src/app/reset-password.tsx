import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ModalHeader, PrimaryButton, SurfaceCard } from '@/components/ui/CraftedPrimitives';
import { api, ApiError } from '@/data/api';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token: recoveryToken } = useLocalSearchParams<{ token?: string }>();
  const { colors } = useSession();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
    };
  }, []);

  async function submit() {
    if (busy) return;
    const oneTimeToken = Array.isArray(recoveryToken) ? recoveryToken[0] : recoveryToken;
    setMessage('');
    if (!oneTimeToken) { setMessage('This recovery link is missing its token. Request a new email.'); return; }
    if (password.length < 8) { setMessage('Use a password with at least 8 characters.'); return; }
    if (password !== confirm) { setMessage('The passwords do not match.'); return; }
    setBusy(true);
    try {
      await api.completePasswordRecovery(oneTimeToken, password);
      setMessage('Password updated. Sign in with your new password.');
      redirectTimerRef.current = setTimeout(() => router.replace('/onboarding'), 900);
    } catch (error) {
      setMessage(error instanceof ApiError && error.code === 'recovery_link_invalid_or_expired'
        ? 'This recovery link has expired or was already used. Request a new email.'
        : 'Could not update the password. Try again.');
    } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: colors.canvas }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 20, paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 24), gap: 16 }}>
        <ModalHeader title="Reset password" subtitle="Choose a new password for your Cashflow account" />
        <SurfaceCard style={{ padding: 16, gap: 12 }}>
          <TextInput value={password} onChangeText={setPassword} autoComplete="new-password" secureTextEntry placeholder="New password (8+ characters)" placeholderTextColor={colors.inkSubtle} style={{ color: colors.ink, fontFamily: fonts.medium, minHeight: 48 }} />
          <TextInput value={confirm} onChangeText={setConfirm} autoComplete="new-password" secureTextEntry placeholder="Confirm new password" placeholderTextColor={colors.inkSubtle} style={{ color: colors.ink, fontFamily: fonts.medium, minHeight: 48 }} />
        </SurfaceCard>
        {!!message && <Text accessibilityLiveRegion="polite" style={{ color: colors.ink }}>{message}</Text>}
        <PrimaryButton label="Update password" loading={busy} onPress={() => void submit()} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
