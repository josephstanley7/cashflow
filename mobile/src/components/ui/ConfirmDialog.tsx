import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';
import { PressScale, SecondaryButton, SurfaceCard } from './CraftedPrimitives';

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  icon = 'delete-outline',
  destructive = true,
  busy = false,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  destructive?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { colors } = useSession();
  const accent = destructive ? colors.expense : colors.strong;
  const accentSoft = destructive ? colors.expenseSoft : colors.incomeSoft;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) onCancel(); }}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (!busy) onCancel(); }} />
        <SurfaceCard style={styles.card}>
          <View style={[styles.iconBadge, { backgroundColor: accentSoft }]}>
            <MaterialIcons name={icon} size={24} color={accent} />
          </View>
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Text style={[styles.message, { color: colors.inkMuted }]}>{message}</Text>
          </View>
          <View style={{ gap: 10 }}>
            <PressScale
              disabled={busy}
              onPress={() => {
                void Haptics.notificationAsync(
                  destructive ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success
                );
                onConfirm();
              }}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
              style={[styles.confirmBtn, { backgroundColor: destructive ? colors.expenseSoft : colors.strong, borderColor: destructive ? 'rgba(158, 58, 38, 0.25)' : colors.strong }]}
            >
              {busy ? (
                <ActivityIndicator size="small" color={accent} />
              ) : (
                <Text style={{ fontFamily: fonts.semiBold, fontSize: 15, color: destructive ? colors.expense : '#FFFFFF' }}>
                  {confirmLabel}
                </Text>
              )}
            </PressScale>
            <SecondaryButton label={cancelLabel} disabled={busy} onPress={onCancel} />
          </View>
        </SurfaceCard>
      </View>
    </Modal>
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
  card: {
    width: '100%',
    maxWidth: 360,
    padding: 22,
    gap: 18,
    borderRadius: 24,
  },
  iconBadge: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.bold, fontSize: 20, letterSpacing: -0.3 },
  message: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  confirmBtn: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
});
