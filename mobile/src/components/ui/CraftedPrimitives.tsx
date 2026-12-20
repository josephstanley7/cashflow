import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Link, useRouter, type Href } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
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
  accessibilityRole = 'button',
  haptic = false,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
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
      accessibilityState={{ disabled: Boolean(disabled) }}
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
}: {
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const { colors } = useSession();
  const isBlocked = Boolean(disabled || loading);
  return (
    <PressScale
      disabled={isBlocked}
      onPress={onPress}
      haptic
      style={[
        styles.primaryBtn,
        { backgroundColor: isBlocked ? colors.disabledBg : colors.strong },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.inverse} />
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
}: {
  label: string;
  icon?: keyof typeof MaterialIcons.glyphMap;
  onPress: () => void;
}) {
  const { colors } = useSession();
  return (
    <PressScale
      onPress={onPress}
      style={[styles.secondaryBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
    >
      {icon ? <MaterialIcons name={icon} size={18} color={colors.ink} /> : null}
      <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>{label}</Text>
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

const tabs: { key: string; href: Href; label: string; icon: keyof typeof MaterialIcons.glyphMap }[] = [
  { key: 'today', href: '/', label: 'Today', icon: 'home' },
  { key: 'accounts', href: '/accounts', label: 'Accounts', icon: 'account-balance-wallet' },
  { key: 'upcoming', href: '/upcoming', label: 'Upcoming', icon: 'calendar-month' },
  { key: 'activity', href: '/activity', label: 'Activity', icon: 'receipt-long' },
  { key: 'profile', href: '/profile', label: 'Profile', icon: 'person' },
];

export function BottomNav({ active }: { active: 'today' | 'accounts' | 'upcoming' | 'activity' | 'profile' }) {
  const { colors } = useSession();
  const insets = useSafeAreaInsets();

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bottomNav,
        {
          backgroundColor: colors.navBg,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Link key={tab.key} href={tab.href} asChild>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              style={styles.navItem}
            >
              <View style={[styles.navPill, { backgroundColor: isActive ? colors.navPill : 'transparent' }]}>
                <MaterialIcons name={tab.icon} size={21} color={isActive ? colors.ink : colors.inkSubtle} />
              </View>
              <Text
                style={[
                  styles.navLabel,
                  {
                    color: isActive ? colors.ink : colors.inkSubtle,
                    fontFamily: isActive ? fonts.bold : fonts.medium,
                  },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          </Link>
        );
      })}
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
  bottomNav: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  navItem: {
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  navPill: {
    width: 52,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navLabel: {
    fontSize: 11,
  },
});
