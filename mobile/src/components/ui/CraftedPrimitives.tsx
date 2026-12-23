import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, Text, View, type AccessibilityState, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

export function PressScale({
  children,
  onPress,
  disabled,
  style,
  accessibilityLabel,
  accessibilityHint,
  accessibilityRole = 'button',
  accessibilityState,
  accessibilityBusy = false,
  haptic = false,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityRole?: 'button' | 'tab' | 'checkbox';
  accessibilityState?: AccessibilityState;
  accessibilityBusy?: boolean;
  haptic?: boolean;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const flat = StyleSheet.flatten(style) || {};
  const outerFlex = flat.flex !== undefined ? { flex: flat.flex } : undefined;

  return (
    <Pressable
      disabled={disabled}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: Boolean(disabled), busy: accessibilityBusy, ...accessibilityState }}
      hitSlop={4}
      style={outerFlex}
      onPressIn={() => {
        if (!reduced && !disabled) {
          scale.set(withTiming(0.97, { duration: 110, easing: EASE_OUT }));
        }
      }}
      onPressOut={() => {
        if (!reduced) {
          scale.set(withTiming(1, { duration: 140, easing: EASE_OUT }));
        }
      }}
      onPress={() => {
        if (haptic) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
    >
      <Animated.View style={[style, animStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

export function PrimaryButton({
  label,
  icon,
  onPress,
  disabled,
  loading,
  accessibilityHint,
}: {
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityHint?: string;
}) {
  const { colors, themeMode } = useSession();
  const isBlocked = Boolean(disabled || loading);
  const activeBorder = themeMode === 'dark' ? '#336D56' : colors.strong;
  return (
    <PressScale
      disabled={isBlocked}
      onPress={onPress}
      haptic
      accessibilityLabel={loading ? `${label}, loading` : label}
      accessibilityHint={accessibilityHint}
      accessibilityBusy={Boolean(loading)}
      style={[
        styles.primaryBtn,
        {
          backgroundColor: isBlocked ? colors.disabledBg : colors.strong,
          borderColor: isBlocked ? colors.disabledBg : activeBorder,
          borderWidth: 1,
        },
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {icon ? <MaterialIcons name={icon} size={20} color={isBlocked ? colors.disabledText : '#FFFFFF'} /> : null}
          <Text style={[styles.primaryBtnText, { color: isBlocked ? colors.disabledText : '#FFFFFF' }]}>{label}</Text>
        </>
      )}
    </PressScale>
  );
}

export function SecondaryButton({
  label,
  icon,
  onPress,
  disabled,
  accessibilityHint,
}: {
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  accessibilityHint?: string;
}) {
  const { colors, themeMode } = useSession();
  const borderColor = themeMode === 'dark' ? '#336D56' : colors.border;
  return (
    <PressScale
      disabled={disabled}
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      style={[styles.secondaryBtn, { backgroundColor: colors.surface, borderColor, opacity: disabled ? 0.55 : 1 }]}
    >
      {icon ? <MaterialIcons name={icon} size={18} color={disabled ? colors.disabledText : colors.ink} /> : null}
      <Text style={[styles.secondaryBtnText, { color: disabled ? colors.disabledText : colors.ink }]}>{label}</Text>
    </PressScale>
  );
}

export function SurfaceCard({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { colors } = useSession();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style]}>
      {children}
    </View>
  );
}

export function ScreenHeader({
  title,
  subtitle,
  rightAction,
}: {
  title: string;
  subtitle?: string;
  rightAction?: React.ReactNode;
}) {
  const { colors } = useSession();
  return (
    <View style={styles.screenHeader}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.pageTitle, { color: colors.ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.pageSub, { color: colors.inkMuted }]}>{subtitle}</Text> : null}
      </View>
      {rightAction}
    </View>
  );
}

export function ModalHeader({
  title,
  subtitle,
  closeIcon = 'arrow-back',
  onBack,
}: {
  title: string;
  subtitle?: string;
  closeIcon?: 'arrow-back' | 'close';
  onBack?: () => void;
}) {
  const router = useRouter();
  const { colors } = useSession();
  return (
    <View style={styles.modalHeader}>
      <PressScale
        onPress={() => {
          if (onBack) {
            onBack();
          } else if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/');
          }
        }}
        accessibilityLabel="Go back"
        style={[styles.iconCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <MaterialIcons name={closeIcon} size={20} color={colors.ink} />
      </PressScale>
      <View style={{ alignItems: 'center', flex: 1 }}>
        <Text style={[styles.modalTitle, { color: colors.ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.modalSub, { color: colors.inkMuted }]}>{subtitle}</Text> : null}
      </View>
      <View style={{ width: 44, height: 44 }} />
    </View>
  );
}

/** Soft ease-out fade used when a tab screen first appears; identical on Android and iOS. */
export function TabFade({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      entering={reduced ? FadeIn.duration(120) : FadeIn.duration(420).easing(EASE_OUT)}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

const tabs: { key: string; href: Href; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'today', href: '/', label: 'Today', icon: 'home' },
  { key: 'accounts', href: '/accounts', label: 'Accounts', icon: 'account-balance-wallet' },
  { key: 'upcoming', href: '/upcoming', label: 'Upcoming', icon: 'calendar-month' },
  { key: 'activity', href: '/activity', label: 'Activity', icon: 'receipt-long' },
  { key: 'profile', href: '/profile', label: 'Profile', icon: 'person' },
];

export function BottomNav({ active }: { active: 'today' | 'accounts' | 'upcoming' | 'activity' | 'profile' }) {
  const router = useRouter();
  const { colors, themeMode } = useSession();
  const insets = useSafeAreaInsets();
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (keyboardVisible) return null;

  const pillBg = themeMode === 'dark' ? 'rgba(14, 36, 28, 0.78)' : 'rgba(255, 255, 255, 0.78)';
  const pillBorder = themeMode === 'dark' ? 'rgba(104, 196, 149, 0.22)' : 'rgba(15, 47, 35, 0.12)';
  const activePillBg = themeMode === 'dark' ? 'rgba(30, 70, 55, 0.90)' : 'rgba(220, 234, 223, 0.92)';
  const activePillBorder = themeMode === 'dark' ? 'rgba(104, 196, 149, 0.35)' : 'rgba(15, 47, 35, 0.14)';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.navDock,
        {
          paddingBottom: insets.bottom > 0 ? insets.bottom : 8,
        },
      ]}
    >
      <View
        accessibilityRole="tablist"
        style={[
          styles.bottomNav,
          {
            backgroundColor: pillBg,
            borderColor: pillBorder,
            shadowOpacity: themeMode === 'dark' ? 0.32 : 0.1,
          },
        ]}
      >
        {tabs.map((tab) => {
          const isActive = tab.key === active;
          return (
            <View key={tab.key} style={[styles.navSlot, isActive && styles.navSlotActive]}>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: isActive }}
                onPress={() => {
                  if (!isActive) {
                    void Haptics.selectionAsync();
                    router.replace(tab.href);
                  }
                }}
                style={styles.navPressable}
              >
                <View
                  style={[
                    styles.navItem,
                    isActive && {
                      backgroundColor: activePillBg,
                      borderColor: activePillBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  {isActive ? (
                    <>
                      <MaterialIcons name={tab.icon} size={20} color={colors.ink} />
                      <Text numberOfLines={1} style={[styles.navLabel, { color: colors.ink, fontFamily: fonts.bold }]}>
                        {tab.label}
                      </Text>
                    </>
                  ) : (
                    <MaterialIcons name={tab.icon} size={23} color={colors.inkMuted} />
                  )}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  primaryBtn: {
    minHeight: 54,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  secondaryBtnText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  screenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pageTitle: {
    fontFamily: fonts.bold,
    fontSize: 28,
    letterSpacing: -0.7,
  },
  pageSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    marginTop: 2,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    gap: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: 17,
  },
  modalSub: {
    fontFamily: fonts.regular,
    fontSize: 12,
    marginTop: 1,
  },
  navDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  bottomNav: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 5,
    gap: 2,
    shadowColor: '#000000',
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  navSlot: {
    flex: 1,
    alignItems: 'stretch',
  },
  navSlotActive: {
    flex: 1.55,
  },
  navPressable: {
    width: '100%',
  },
  navItem: {
    width: '100%',
    minHeight: 48,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    gap: 2,
  },
  navLabel: {
    fontSize: 10.5,
    letterSpacing: -0.1,
  },
});
