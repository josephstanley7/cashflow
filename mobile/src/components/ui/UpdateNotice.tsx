import { MaterialIcons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import * as Updates from 'expo-updates';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';
import { PressScale, PrimaryButton, SurfaceCard } from './CraftedPrimitives';

const LAST_SEEN_KEY = 'cashflow_last_seen_update_id';

type BannerState = 'hidden' | 'downloading' | 'ready';

function getUpdateSummary(): string {
  const manifest = Updates.manifest as { metadata?: { message?: string }; extra?: { expoClient?: { name?: string } } } | null;
  const msg = manifest?.metadata?.message;
  if (typeof msg === 'string' && msg.trim().length > 0) return msg.trim();
  return 'Bug fixes and improvements are now installed on your device.';
}

export function UpdateNotice() {
  const insets = useSafeAreaInsets();
  const { colors } = useSession();
  const [banner, setBanner] = useState<BannerState>('hidden');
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
        setBanner('downloading');
        await Updates.fetchUpdateAsync();
        if (!cancelled) setBanner('ready');
      } catch {
        if (!cancelled) setBanner('hidden');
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
      {banner !== 'hidden' ? (
        <View
          style={[
            styles.bannerWrap,
            { top: Math.max(insets.top, 12) + 6 },
          ]}
          pointerEvents="box-none"
        >
          <View
            style={[
              styles.banner,
              {
                backgroundColor: colors.strong,
                borderColor: 'rgba(255,255,255,0.16)',
              },
            ]}
          >
            {banner === 'downloading' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <MaterialIcons name="system-update" size={18} color="#E3B963" />
            )}
            <Text style={styles.bannerText} numberOfLines={2}>
              {banner === 'downloading'
                ? 'Downloading new update...'
                : 'Update ready. Restart to apply.'}
            </Text>
            {banner === 'ready' ? (
              <PressScale
                onPress={() => void Updates.reloadAsync()}
                style={styles.restartBtn}
              >
                <Text style={styles.restartText}>Restart</Text>
              </PressScale>
            ) : null}
            <Pressable
              onPress={() => setBanner('hidden')}
              accessibilityLabel="Dismiss update notice"
              hitSlop={8}
            >
              <MaterialIcons name="close" size={18} color="rgba(255,255,255,0.72)" />
            </Pressable>
          </View>
        </View>
      ) : null}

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
  bannerWrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 100,
    alignItems: 'center',
  },
  banner: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  bannerText: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  restartBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#E3B963',
  },
  restartText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: '#062B23',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 26, 20, 0.54)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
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
});
