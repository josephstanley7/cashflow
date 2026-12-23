import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from 'react-native';

export const SPLASH_BACKGROUND = '#062B23';
export const SPLASH_SIZE = 176;
const WORDMARK_INK = '#F5F2E8';
const TOTAL_DURATION = 1450;

const emblem = require('../../../assets/branding/splash-emblem.png');
const emblemLight = require('../../../assets/branding/emblem-light.png');
const layerFlowLower = require('../../../assets/branding/layer-flow-lower.png');
const layerCrescent = require('../../../assets/branding/layer-crescent.png');
const layerFlowBanknote = require('../../../assets/branding/layer-flow-banknote.png');
const layerSeal = require('../../../assets/branding/layer-seal.png');

const ALL_ASSETS_MASK = (1 << 5) - 1;
const EASE_OUT_EXPO = Easing.bezier(0.23, 1, 0.32, 1);

export type SplashMode = 'system' | 'static' | 'reduced' | 'failure';

export function BrandSplash({
  ready,
  onDone,
  onPaint,
  mode = 'system',
  speed = 1,
  size = SPLASH_SIZE,
}: {
  ready: boolean;
  onDone: () => void;
  onPaint?: () => void;
  mode?: SplashMode;
  speed?: number;
  size?: number;
}) {
  const [reduced, setReduced] = useState<boolean>();
  const [laidOut, setLaidOut] = useState(false);
  const [emblemLoaded, setEmblemLoaded] = useState(false);
  const [loadedMask, setLoadedMask] = useState(0);
  const [failed, setFailed] = useState(mode === 'failure');
  const [skip, setSkip] = useState(false);
  const [settled, setSettled] = useState(false);

  const progress = useAnimatedValue(0);
  const overlayOpacity = useAnimatedValue(1);

  const assetsReady = emblemLoaded && loadedMask === ALL_ASSETS_MASK;
  const staticOnly = mode !== 'system' || reduced === true || failed || skip;

  useEffect(() => {
    let active = true;
    let changed = false;
    const pref = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      changed = true;
      setReduced(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then(
      (value) => {
        if (active && !changed) setReduced(value);
      },
      () => {
        if (active && !changed) setReduced(true);
      }
    );
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') setSkip(true);
    });
    return () => {
      active = false;
      pref.remove();
      appState.remove();
    };
  }, []);

  const canPlay = laidOut && assetsReady && reduced === false && !staticOnly;

  useEffect(() => {
    if (canPlay || failed || skip || (staticOnly && emblemLoaded)) return;
    const watchdog = setTimeout(() => setSkip(true), 2500);
    return () => clearTimeout(watchdog);
  }, [canPlay, emblemLoaded, failed, skip, staticOnly]);

  useEffect(() => {
    if (laidOut && (emblemLoaded || failed || skip)) {
      onPaint?.();
    }
  }, [emblemLoaded, failed, laidOut, onPaint, skip]);

  useEffect(() => {
    if (!canPlay) return;
    const anim = Animated.timing(progress, {
      toValue: TOTAL_DURATION,
      duration: TOTAL_DURATION / Math.max(0.1, speed),
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    anim.start(({ finished }) => {
      if (finished) setSettled(true);
    });
    return () => anim.stop();
  }, [canPlay, progress, speed]);

  useEffect(() => {
    if (!ready || !laidOut || (!emblemLoaded && !failed && !skip) || (!settled && !staticOnly)) {
      return;
    }
    if (mode === 'reduced') {
      onDone();
      return;
    }
    const exitDuration = reduced !== false ? 120 : 360;
    const exit = Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: exitDuration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    exit.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => exit.stop();
  }, [emblemLoaded, failed, laidOut, mode, onDone, overlayOpacity, ready, reduced, settled, skip, staticOnly]);

  const animating = canPlay && !settled;
  const scaleRatio = size / SPLASH_SIZE;

  const track = (inputRange: number[], outputRange: number[]) =>
    progress.interpolate({
      inputRange,
      outputRange,
      extrapolate: 'clamp',
      easing: EASE_OUT_EXPO,
    });

  const markLoaded = (bit: number) => () => setLoadedMask((prev) => prev | (1 << bit));

  return (
    <Animated.View
      onLayout={() => setLaidOut(true)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, { opacity: overlayOpacity }]}
    >
      <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
          {(failed || skip) && !emblemLoaded && <Text style={styles.fallbackTitle}>Cashflow</Text>}

          {!failed && (
            <Animated.Image
              source={emblem}
              fadeDuration={0}
              resizeMode="contain"
              onLoad={() => setEmblemLoaded(true)}
              onError={() => setFailed(true)}
              style={[
                styles.layer,
                {
                  opacity: animating
                    ? progress.interpolate({
                        inputRange: [0, 180, 1020, 1220],
                        outputRange: [1, 0.22, 0.22, 1],
                        extrapolate: 'clamp',
                      })
                    : 1,
                },
              ]}
            />
          )}

          {!staticOnly && !settled && (
            <>
              {/* Stage 1: Awakening (0 - 280ms) — lower sweeping curve */}
              <Animated.Image
                source={layerFlowLower}
                fadeDuration={0}
                resizeMode="contain"
                onLoad={markLoaded(0)}
                onError={() => setFailed(true)}
                style={[
                  styles.layer,
                  {
                    opacity: animating ? track([0, 280], [0, 1]) : 0,
                    transform: [
                      { translateX: animating ? track([0, 280], [-4 * scaleRatio, 0]) : 0 },
                      { translateY: animating ? track([0, 280], [6 * scaleRatio, 0]) : 0 },
                      { scale: animating ? track([0, 280], [0.97, 1]) : 1 },
                    ],
                  },
                ]}
              />

              {/* Stage 2: The golden C (160 - 660ms) */}
              <Animated.Image
                source={layerCrescent}
                fadeDuration={0}
                resizeMode="contain"
                onLoad={markLoaded(1)}
                onError={() => setFailed(true)}
                style={[
                  styles.layer,
                  {
                    opacity: animating ? track([160, 660], [0, 1]) : 0,
                    transform: [
                      { translateX: animating ? track([160, 660], [-5 * scaleRatio, 0]) : 0 },
                      { translateY: animating ? track([160, 660], [-4 * scaleRatio, 0]) : 0 },
                      { scale: animating ? track([160, 660], [0.94, 1]) : 1 },
                    ],
                  },
                ]}
              />

              {/* Stage 3: The flow & integrated banknote (620 - 1080ms) */}
              <Animated.Image
                source={layerFlowBanknote}
                fadeDuration={0}
                resizeMode="contain"
                onLoad={markLoaded(2)}
                onError={() => setFailed(true)}
                style={[
                  styles.layer,
                  {
                    opacity: animating ? track([620, 1080], [0, 1]) : 0,
                    transform: [
                      { translateX: animating ? track([620, 1080], [10 * scaleRatio, 0]) : 0 },
                      { translateY: animating ? track([620, 1080], [8 * scaleRatio, 0]) : 0 },
                      { scale: animating ? track([620, 1080], [0.95, 1]) : 1 },
                    ],
                  },
                ]}
              />

              <Animated.Image
                source={layerSeal}
                fadeDuration={0}
                resizeMode="contain"
                onLoad={markLoaded(3)}
                onError={() => setFailed(true)}
                style={[
                  styles.layer,
                  {
                    opacity: animating ? track([720, 1080], [0, 1]) : 0,
                    transform: [{ scale: animating ? track([720, 1080], [0.85, 1]) : 1 }],
                  },
                ]}
              />

              {/* Restrained metallic specular sweep */}
              <Animated.Image
                source={emblemLight}
                fadeDuration={0}
                resizeMode="contain"
                onLoad={markLoaded(4)}
                onError={() => setFailed(true)}
                style={[
                  styles.layer,
                  {
                    opacity: animating
                      ? progress.interpolate({
                          inputRange: [760, 1040, 1340],
                          outputRange: [0, 0.85, 0],
                          extrapolate: 'clamp',
                        })
                      : 0,
                  },
                ]}
              />
            </>
          )}
        {/* Stage 4: Brand arrival — Cashflow wordmark positioned below dead-center emblem */}
        <Animated.Text
          style={[
            styles.wordmark,
            {
              opacity: animating ? track([1050, 1400], [0, 1]) : 1,
              transform: [{ translateY: animating ? track([1050, 1400], [8, 0]) : 0 }],
            },
          ]}
        >
          Cashflow
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: SPLASH_BACKGROUND,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  layer: {
    position: 'absolute',
    width: '100%',
    height: '100%',
  },
  wordmark: {
    position: 'absolute',
    top: '100%',
    marginTop: 18,
    color: WORDMARK_INK,
    fontSize: 30,
    fontFamily: 'CormorantGaramond_700Bold',
    letterSpacing: 0.4,
  },
  fallbackTitle: {
    color: '#ECCA68',
    fontSize: 30,
    fontFamily: 'CormorantGaramond_700Bold',
  },
});
