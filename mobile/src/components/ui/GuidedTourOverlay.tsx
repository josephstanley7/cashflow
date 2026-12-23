import { MaterialIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from '@/components/ui/CraftedPrimitives';
import { useSession } from '@/data/session';
import { fonts } from '@/theme/tokens';

interface TourStep {
  route: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  body: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    route: '/',
    icon: 'dashboard',
    title: 'Your daily command center',
    body: "See what's truly safe to spend after bills are set aside, and tap Expense, Income, or Transfer to log in seconds.",
  },
  {
    route: '/insights?tab=goals',
    icon: 'savings',
    title: 'Savings goals & monthly budgets',
    body: 'Create savings targets, add GH₵ anytime, and switch to Budgets or Overview above to track spending limits.',
  },
  {
    route: '/accounts',
    icon: 'account-balance-wallet',
    title: 'All your MoMo, bank & cash',
    body: 'View live balances for every account, add new ones, or tap an account to reconcile its balance.',
  },
  {
    route: '/upcoming',
    icon: 'event-note',
    title: 'Bills, debts & subscriptions',
    body: 'Filter by Subscriptions, Bills, or Income. Nothing deducts automatically — you confirm when you actually pay.',
  },
  {
    route: '/activity',
    icon: 'receipt-long',
    title: 'Search & edit your history',
    body: 'Search by category, note, or amount, filter by account, and swipe right to edit or left to delete.',
  },
  {
    route: '/',
    icon: 'verified',
    title: "You're all set!",
    body: 'You can replay this tour anytime from your Profile tab. Ready to track your money with clarity?',
  },
];

export function GuidedTourOverlay() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { colors, themeMode, endTour } = useSession();
  const [stepIdx, setStepIdx] = useState(0);

  const step = TOUR_STEPS[stepIdx];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  function goToStep(nextIdx: number) {
    const target = TOUR_STEPS[nextIdx];
    if (!target) return;
    setStepIdx(nextIdx);
    void Haptics.selectionAsync();
    router.replace(target.route as never);
  }

  function handleNext() {
    if (isLast) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      endTour();
      return;
    }
    goToStep(stepIdx + 1);
  }

  function handleBack() {
    if (isFirst) return;
    goToStep(stepIdx - 1);
  }

  function handleSkip() {
    void Haptics.selectionAsync();
    endTour();
  }

  const cardShadow = Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: themeMode === 'dark' ? 0.45 : 0.16,
      shadowRadius: 20,
    },
    android: { elevation: 12 },
    default: {},
  });

  return (
    <View
      pointerEvents="box-none"
      style={styles.overlay}
      accessibilityViewIsModal={false}
    >
      <Animated.View
        entering={reduced ? undefined : FadeInDown.duration(220)}
        exiting={reduced ? undefined : FadeOutDown.duration(180)}
        style={[
          styles.card,
          cardShadow,
          {
            bottom: Math.max(insets.bottom, 12) + 84,
            backgroundColor: colors.surface,
            borderColor: themeMode === 'dark' ? '#2A5544' : colors.border,
          },
        ]}
      >
        <View style={styles.topRow}>
          <View style={styles.stepMeta}>
            <View style={[styles.iconBadge, { backgroundColor: colors.incomeSoft }]}>
              <MaterialIcons name={step.icon} size={18} color={colors.income} />
            </View>
            <Text style={[styles.stepCounter, { color: colors.inkMuted }]}>
              Step {stepIdx + 1} of {TOUR_STEPS.length}
            </Text>
          </View>

          <PressScale
            onPress={handleSkip}
            accessibilityRole="button"
            accessibilityLabel="Skip tour"
            style={styles.skipBtn}
          >
            <Text style={[styles.skipText, { color: colors.inkMuted }]}>Skip</Text>
          </PressScale>
        </View>

        <View style={styles.bodyWrap}>
          <Text style={[styles.title, { color: colors.ink }]}>{step.title}</Text>
          <Text style={[styles.body, { color: colors.inkMuted }]}>{step.body}</Text>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.dotsRow} accessibilityElementsHidden importantForAccessibility="no">
            {TOUR_STEPS.map((_, idx) => {
              const active = idx === stepIdx;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      width: active ? 18 : 6,
                      backgroundColor: active ? colors.strong : colors.border,
                    },
                  ]}
                />
              );
            })}
          </View>

          <View style={styles.actionsRow}>
            {!isFirst ? (
              <PressScale
                onPress={handleBack}
                accessibilityRole="button"
                accessibilityLabel="Previous step"
                style={[styles.backBtn, { backgroundColor: colors.soft, borderColor: colors.border }]}
              >
                <Text style={[styles.backText, { color: colors.ink }]}>Back</Text>
              </PressScale>
            ) : null}

            <PressScale
              onPress={handleNext}
              accessibilityRole="button"
              accessibilityLabel={isLast ? 'Finish tour' : 'Next step'}
              style={[styles.nextBtn, { backgroundColor: colors.strong }]}
            >
              <Text style={styles.nextText}>{isLast ? 'Finish' : 'Next →'}</Text>
            </PressScale>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 40,
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  stepMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCounter: {
    fontFamily: fonts.semiBold,
    fontSize: 12,
    letterSpacing: 0.2,
  },
  skipBtn: {
    minHeight: 36,
    minWidth: 44,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  bodyWrap: {
    gap: 4,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 17,
    letterSpacing: -0.3,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 19,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 2,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
  },
  nextBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
});
