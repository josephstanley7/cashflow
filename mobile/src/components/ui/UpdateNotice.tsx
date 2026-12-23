import { MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';
import { PrimaryButton, SurfaceCard } from './CraftedPrimitives';

const LAST_SEEN_KEY = 'cashflow_last_seen_update_id';

type NoticeState = 'hidden' | 'downloading' | 'ready';

function getUpdateSummary(): string {
  const manifest = Updates.manifest as { metadata?: { message?: string } } | null;
  const msg = manifest?.metadata?.message;
  if (typeof msg === 'string' && msg.trim().length > 0) return msg.trim();
  return 'Bug fixes and improvements are now installed on your device.';
}

function DownloadPulse({ color, glow }: { color: string; glow: string }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  const bob = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1, false);
    bob.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 650, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: 650, easing: Easing.inOut(Easing.quad) })
      ),
      -1,
      false
    );
    return () => {
      cancelAnimation(pulse);
      cancelAnimation(bob);
    };
  }, [reduced, pulse, bob]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: 0.55 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.9 }],
  }));
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -4 + bob.value * 8 }],
  }));

  return (
    <View style={styles.pulseWrap}>
      <Animated.View style={[styles.pulseRing, { backgroundColor: glow }, ringStyle]} />
      <View style={[styles.pulseCore, { backgroundColor: color }]}>
        <Animated.View style={arrowStyle}>
          <MaterialIcons name="arrow-downward" size={30} color="#FFFFFF" />
        </Animated.View>
      </View>
    </View>
  );
}

function FlipCoin({ onDone }: { onDone: () => void }) {
  const reduced = useReducedMotion();
  const rotation = useSharedValue(0);
  const [flipping, setFlipping] = useState(false);

  function start() {
    if (flipping) return;
    setFlipping(true);
    if (reduced) {
      onDone();
      return;
    }
    rotation.value = withTiming(720, { duration: 1300, easing: Easing.inOut(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(onDone)();
    });
  }

  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 600 }, { rotateY: `${rotation.value}deg` }],
  }));

  return (
    <Pressable
      onPress={start}
      disabled={flipping}
      accessibilityRole="button"
      accessibilityLabel="Restart to apply the update"
      accessibilityHint="Flips the coin twice, then restarts the app"
      style={styles.coinPress}
    >
      <Animated.View style={[styles.coin, coinStyle]}>
        <View style={styles.coinInner}>
          <Text style={styles.coinSymbol}>GH₵</Text>
        </View>
      </Animated.View>
      <Text style={styles.coinHint}>{flipping ? 'Restarting...' : 'Tap the coin to restart'}</Text>
    </Pressable>
  );
}

export function UpdateNotice() {
  const { colors } = useSession();
  const [notice, setNotice] = useState<NoticeState>('hidden');
  const [whatsNewVisible, setWhatsNewVisible] = useState(false);
  const [whatsNewText, setWhatsNewText] = useState('');

  useEffect(() => {
    if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;

    let cancelled = false;

    async function checkReleaseNotes() {
      const currentId = Updates.updateId;
      if (!currentId) return;
      try {
        const lastSeen = await SecureStore.getItemAsync(LAST_SEEN_KEY);
        if (lastSeen && lastSeen !== currentId && !cancelled) {
          setWhatsNewText(getUpdateSummary());
          setWhatsNewVisible(true);
        }
        await SecureStore.setItemAsync(LAST_SEEN_KEY, currentId);
      } catch {
        // Non-critical; ignore storage errors.
      }
    }

    async function checkForUpdate() {
      try {
        const result = await Updates.checkForUpdateAsync();
        if (cancelled || !result.isAvailable) return;
        setNotice('downloading');
        await Updates.fetchUpdateAsync();
        if (!cancelled) setNotice('ready');
      } catch {
        if (!cancelled) setNotice('hidden');
      }
    }

    void checkReleaseNotes();
    void checkForUpdate();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <>
      <Modal visible={notice !== 'hidden'} transparent animationType="fade" onRequestClose={() => { if (notice === 'ready') setNotice('hidden'); }}>
        <View style={styles.backdrop}>
          <SurfaceCard style={styles.updateCard}>
            {notice === 'downloading' ? (
              <>
                <DownloadPulse color={colors.strong} glow={colors.income} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink, textAlign: 'center' }}>
                  Downloading new update
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.inkMuted, textAlign: 'center' }}>
                  Hang tight. This only takes a moment.
                </Text>
              </>
            ) : (
              <>
                <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink, textAlign: 'center' }}>
                  Update ready
                </Text>
                <FlipCoin onDone={() => void Updates.reloadAsync()} />
                <Pressable onPress={() => setNotice('hidden')} accessibilityLabel="Restart later" hitSlop={8}>
                  <Text style={{ fontFamily: fonts.semiBold, fontSize: 13, color: colors.inkMuted }}>Later</Text>
                </Pressable>
              </>
            )}
          </SurfaceCard>
        </View>
      </Modal>

      <Modal
        visible={whatsNewVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setWhatsNewVisible(false)}
      >
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setWhatsNewVisible(false)} />
          <SurfaceCard style={styles.modalCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={[styles.badgeIcon, { backgroundColor: colors.incomeSoft }]}>
                <MaterialIcons name="new-releases" size={20} color={colors.income} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: colors.ink }}>
                  Cashflow updated
                </Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 12, color: colors.inkMuted }}>
                  What&apos;s new in this update
                </Text>
              </View>
            </View>
            <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.inkMuted }}>
              {whatsNewText}
            </Text>
            <PrimaryButton label="Got it" icon="check" onPress={() => setWhatsNewVisible(false)} />
          </SurfaceCard>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 26, 20, 0.54)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  updateCard: {
    width: '100%',
    maxWidth: 320,
    padding: 24,
    gap: 16,
    borderRadius: 24,
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    padding: 20,
    gap: 14,
    borderRadius: 22,
  },
  badgeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseWrap: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  pulseCore: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinPress: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  coin: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#E3B963',
    borderWidth: 4,
    borderColor: '#C79A3B',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  coinInner: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
    borderColor: '#B98A2C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  coinSymbol: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: '#062B23',
  },
  coinHint: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: '#8A8F86',
  },
});
