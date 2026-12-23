import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, Text, type TextStyle, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  FadeInUp,
  FadeOutUp,
  LinearTransition,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, palettes, type ThemeMode } from '@/theme/tokens';

const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedPath = Animated.createAnimatedComponent(Path);

// --- 1. Number Odometer ---
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

function OdometerDigit({ digit, style, height }: { digit: string; style: TextStyle; height: number }) {
  const reduced = useReducedMotion();
  const target = Number(digit);
  const offset = useSharedValue(target * height);

  useEffect(() => {
    const next = target * height;
    offset.set(reduced ? next : withTiming(next, { duration: 360, easing: EASE_OUT }));
  }, [target, height, reduced, offset]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -offset.get() }],
  }));

  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Animated.View style={animStyle}>
        {DIGITS.map((d) => (
          <View key={d} style={{ height, justifyContent: 'center', alignItems: 'center' }}>
            <Text style={[style, { lineHeight: height, includeFontPadding: false, textAlignVertical: 'center' }]}>
              {d}
            </Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

export function OdometerText({ value, style }: { value: string; style: TextStyle }) {
  const { fontScale } = useWindowDimensions();
  const fontSize = typeof style.fontSize === 'number' ? style.fontSize : 16;
  const baseLine = typeof style.lineHeight === 'number' ? style.lineHeight : Math.ceil(fontSize * 1.3);
  const lineHeight = Math.ceil(baseLine * fontScale);
  const chars = value.split('');

  return (
    <View style={styles.odoRow} accessibilityLabel={value}>
      {chars.map((ch, idx) => {
        if (ch >= '0' && ch <= '9') {
          return <OdometerDigit key={`d-${chars.length - idx}`} digit={ch} style={style} height={lineHeight} />;
        }
        return (
          <View key={`c-${chars.length - idx}-${ch}`} style={{ height: lineHeight, justifyContent: 'center' }}>
            <Text style={[style, { lineHeight, includeFontPadding: false, textAlignVertical: 'center' }]}>
              {ch}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// --- 2. Checkmark Draw ---
export function AnimatedCheckmark({
  size = 52,
  color = '#1F6B48',
  bgColor = '#E3F1EA',
}: {
  size?: number;
  color?: string;
  bgColor?: string;
}) {
  const reduced = useReducedMotion();
  const circleLen = 132;
  const tickLen = 36;
  const circleProgress = useSharedValue(reduced ? 0 : circleLen);
  const tickProgress = useSharedValue(reduced ? 0 : tickLen);

  useEffect(() => {
    if (reduced) {
      circleProgress.set(0);
      tickProgress.set(0);
      return;
    }
    circleProgress.set(circleLen);
    tickProgress.set(tickLen);
    circleProgress.set(withTiming(0, { duration: 320, easing: EASE_OUT }));
    tickProgress.set(withDelay(180, withTiming(0, { duration: 240, easing: EASE_OUT })));
  }, [reduced, circleProgress, tickProgress]);

  const circleProps = useAnimatedProps(() => ({
    strokeDashoffset: circleProgress.get(),
  }));

  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: tickProgress.get(),
  }));

  return (
    <View style={[styles.checkWrap, { width: size, height: size, borderRadius: size / 2, backgroundColor: bgColor }]}>
      <Svg width={size} height={size} viewBox="0 0 52 52">
        <AnimatedCircle
          cx="26"
          cy="26"
          r="21"
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeDasharray={circleLen}
          animatedProps={circleProps}
          strokeLinecap="round"
        />
        <AnimatedPath
          d="M17 26.5 L23.5 33 L35.5 20"
          fill="none"
          stroke={color}
          strokeWidth="3"
          strokeDasharray={tickLen}
          animatedProps={tickProps}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}

// --- 3. Toast Stack ---
export type ToastKind = 'success' | 'info' | 'error';

interface ToastEntry {
  id: number;
  message: string;
  kind: ToastKind;
}

interface ToastContextValue {
  showToast: (message: string, kind?: ToastKind) => void;
}

const ToastContext = createContext<ToastContextValue>({ showToast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children, themeMode }: { children: React.ReactNode; themeMode: ThemeMode }) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [expanded, setExpanded] = useState(false);
  const nextId = useRef(1);
  const colors = palettes[themeMode];

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (next.length <= 1) setExpanded(false);
      return next;
    });
  }, []);

  const showToast = useCallback(
    (message: string, kind: ToastKind = 'success') => {
      const id = nextId.current++;
      setToasts((prev) => [{ id, message, kind }, ...prev].slice(0, 4));
      setTimeout(() => dismiss(id), 3200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toasts.length > 0 ? (
        <View pointerEvents="box-none" style={[styles.toastHost, { top: insets.top + 8 }]}>
          {toasts.map((toast, idx) => {
            const isTop = idx === 0;
            const scale = expanded ? 1 : Math.max(0.88, 1 - idx * 0.05);
            const translateY = expanded ? idx * 58 : idx * 8;
            const opacity = expanded ? 1 : Math.max(0.45, 1 - idx * 0.25);
            const iconColor =
              toast.kind === 'error' ? colors.expense : toast.kind === 'info' ? colors.info : colors.income;
            const iconBg =
              toast.kind === 'error' ? colors.expenseSoft : toast.kind === 'info' ? colors.infoSoft : colors.incomeSoft;
            const iconName =
              toast.kind === 'error' ? 'error-outline' : toast.kind === 'info' ? 'info-outline' : 'check-circle';

            return (
              <Animated.View
                key={toast.id}
                entering={reduced ? undefined : FadeInUp.duration(200)}
                exiting={reduced ? undefined : FadeOutUp.duration(160)}
                layout={reduced ? undefined : LinearTransition.duration(200)}
                style={[
                  styles.toastCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    zIndex: 100 - idx,
                    opacity,
                    transform: [{ translateY }, { scale }],
                  },
                ]}
              >
                <Pressable
                  onPress={() => {
                    if (toasts.length > 1 && !expanded) {
                      setExpanded(true);
                    } else {
                      dismiss(toast.id);
                    }
                  }}
                  style={styles.toastPress}
                >
                  <View style={[styles.toastIcon, { backgroundColor: iconBg }]}>
                    <MaterialIcons name={iconName} size={18} color={iconColor} />
                  </View>
                  <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.semiBold, fontSize: 13, color: colors.ink }}>
                    {toast.message}
                  </Text>
                  {isTop && toasts.length > 1 && !expanded ? (
                    <View style={[styles.stackCount, { backgroundColor: colors.soft }]}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.inkMuted }}>+{toasts.length - 1}</Text>
                    </View>
                  ) : (
                    <MaterialIcons name="close" size={16} color={colors.inkSubtle} />
                  )}
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

// --- 4. Dark Mode Ink Wipe ---
export function ThemeWipeOverlay({
  wipe,
  themeMode,
}: {
  wipe: { key: number; x: number; y: number; color: string; targetMode: ThemeMode } | null;
  themeMode: ThemeMode;
}) {
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const fade = useSharedValue(0);
  const activeKeyRef = useRef<number | null>(null);

  useEffect(() => {
    if (!wipe || reduced) return;
    activeKeyRef.current = wipe.key;
    progress.set(0);
    fade.set(1);
    progress.set(withTiming(1, { duration: 540, easing: EASE_IN_OUT }));
  }, [wipe, reduced, progress, fade]);

  useEffect(() => {
    if (!wipe || reduced) return;
    if (activeKeyRef.current === wipe.key && themeMode === wipe.targetMode) {
      fade.set(withDelay(140, withTiming(0, { duration: 240, easing: EASE_OUT })));
    }
  }, [themeMode, wipe, reduced, fade]);

  const maxDist = Math.hypot(width, height) * 1.15;

  const circleStyle = useAnimatedStyle(() => {
    const scale = 0.02 + progress.get() * 1.05;
    return {
      opacity: fade.get(),
      transform: [{ scale }],
    };
  });

  if (!wipe || reduced) return null;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: wipe.x - maxDist,
            top: wipe.y - maxDist,
            width: maxDist * 2,
            height: maxDist * 2,
            borderRadius: maxDist,
            backgroundColor: wipe.color,
          },
          circleStyle,
        ]}
      />
    </View>
  );
}

// --- 5. Swipeable Row (Swipe Right = Edit, Swipe Left = Delete) ---
const SWIPE_THRESHOLD = 84;

export function SwipeableRow({
  children,
  onEdit,
  onDelete,
  editColor,
  deleteColor,
  surfaceColor,
}: {
  children: React.ReactNode;
  onEdit: () => void;
  onDelete: () => void;
  editColor: string;
  deleteColor: string;
  surfaceColor: string;
}) {
  const reduced = useReducedMotion();
  const translateX = useSharedValue(0);
  const firedHaptic = useSharedValue<'edit' | 'delete' | null>(null);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderMove: (_, g) => {
          const clamped = Math.max(-132, Math.min(132, g.dx));
          translateX.set(clamped);
          if (clamped >= SWIPE_THRESHOLD && firedHaptic.get() !== 'edit') {
            firedHaptic.set('edit');
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          } else if (clamped <= -SWIPE_THRESHOLD && firedHaptic.get() !== 'delete') {
            firedHaptic.set('delete');
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          } else if (Math.abs(clamped) < SWIPE_THRESHOLD) {
            firedHaptic.set(null);
          }
        },
        onPanResponderRelease: (_, g) => {
          const dx = g.dx;
          firedHaptic.set(null);
          translateX.set(reduced ? 0 : withSpring(0, { duration: 280, dampingRatio: 0.85 }));
          if (dx >= SWIPE_THRESHOLD) {
            onEdit();
          } else if (dx <= -SWIPE_THRESHOLD) {
            onDelete();
          }
        },
        onPanResponderTerminate: () => {
          firedHaptic.set(null);
          translateX.set(reduced ? 0 : withSpring(0, { duration: 240, dampingRatio: 0.9 }));
        },
      }),
    [reduced, translateX, firedHaptic, onEdit, onDelete]
  );

  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const editBackdropStyle = useAnimatedStyle(() => ({
    opacity: translateX.get() > 4 ? Math.min(1, translateX.get() / 40) : 0,
  }));

  const deleteBackdropStyle = useAnimatedStyle(() => ({
    opacity: translateX.get() < -4 ? Math.min(1, -translateX.get() / 40) : 0,
  }));

  return (
    <View style={styles.swipeContainer}>
      <Animated.View style={[styles.swipeActionLeft, { backgroundColor: editColor }, editBackdropStyle]}>
        <MaterialIcons name="edit" size={18} color="#FFFFFF" />
        <Text style={styles.swipeActionText}>Edit</Text>
      </Animated.View>
      <Animated.View style={[styles.swipeActionRight, { backgroundColor: deleteColor }, deleteBackdropStyle]}>
        <Text style={styles.swipeActionText}>Delete</Text>
        <MaterialIcons name="delete-outline" size={18} color="#FFFFFF" />
      </Animated.View>
      <Animated.View
        {...panResponder.panHandlers}
        style={[{ backgroundColor: surfaceColor }, rowStyle]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  odoRow: { flexDirection: 'row', alignItems: 'center' },
  checkWrap: { alignItems: 'center', justifyContent: 'center' },
  toastHost: { position: 'absolute', left: 16, right: 16, zIndex: 999, alignItems: 'center' },
  toastCard: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 16,
    borderWidth: 1,
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.10)',
  },
  toastPress: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  toastIcon: { width: 30, height: 30, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  stackCount: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  swipeContainer: { position: 'relative', overflow: 'hidden' },
  swipeActionLeft: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingLeft: 18,
    gap: 6,
  },
  swipeActionRight: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 18,
    gap: 6,
  },
  swipeActionText: { fontFamily: fonts.bold, fontSize: 13, color: '#FFFFFF' },
});
