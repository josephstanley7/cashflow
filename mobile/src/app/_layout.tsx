import { useCallback, useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { CormorantGaramond_600SemiBold, CormorantGaramond_700Bold } from '@expo-google-fonts/cormorant-garamond';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Button, DevSettings, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppLockScreen } from '@/components/ui/AppLockScreen';
import { GuidedTourOverlay } from '@/components/ui/GuidedTourOverlay';
import { UpdateNotice } from '@/components/ui/UpdateNotice';
import { SessionProvider, useSession } from '@/data/session';

import { BrandSplash, SPLASH_BACKGROUND } from '@/components/splash/BrandSplash';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });
let startupShown = false;

function AppNavigator() {
  const { ready, colors, themeMode, token, isLocked } = useSession();
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!ready || token) return;
    const head = segments[0];
    if (head !== 'onboarding' && head !== 'reset-password') {
      router.replace('/onboarding');
    }
  }, [ready, token, segments, router]);

  useEffect(() => {
    if (!token || isLocked) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (response?.notification.request.content.data?.route === '/upcoming') {
        router.navigate('/upcoming');
        Notifications.clearLastNotificationResponse();
      }
    };
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router, token, isLocked]);

  return (
    <>
      <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
          animation: 'none',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="accounts" options={{ animation: 'none' }} />
        <Stack.Screen name="upcoming" options={{ animation: 'none' }} />
        <Stack.Screen name="activity" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="account/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="reconcile/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="import" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="estimate" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="insights" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="plan" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    CormorantGaramond_600SemiBold,
    CormorantGaramond_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  const [attempt, setAttempt] = useState(0);
  return (
    <SafeAreaProvider>
      <SessionProvider key={attempt}>
        <Startup fontsReady={fontsLoaded || !!fontError} retry={() => setAttempt(value => value + 1)} />
      </SessionProvider>
    </SafeAreaProvider>
  );
}

function Startup({ fontsReady, retry }: { fontsReady: boolean; retry: () => void }) {
  const { ready, colors, themeMode, token, user, isLocked, tourActive, biometricsEnabled, unlockApp, forgotPinSignOut } = useSession();
  const [visible, setVisible] = useState(!startupShown);
  const [laidOut, setLaidOut] = useState(false);
  const [stalled, setStalled] = useState(false);
  const [preview, setPreview] = useState(false);
  const canNavigate = ready && fontsReady;

  useEffect(() => {
    if (canNavigate) return;
    const watchdog = setTimeout(() => setStalled(true), 8000);
    return () => clearTimeout(watchdog);
  }, [canNavigate]);

  useEffect(() => {
    if (__DEV__) DevSettings.addMenuItem('Cashflow splash preview', () => setPreview(true));
  }, []);

  const hideNative = useCallback(() => {
    void SplashScreen.hideAsync().catch(() => {});
  }, []);
  useEffect(() => {
    if (!visible) hideNative();
  }, [hideNative, visible]);

  const dismiss = useCallback(() => {
    startupShown = true;
    setVisible(false);
  }, []);

  const Preview = __DEV__ && preview
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro can strip this development-only preview from release bundles.
    ? require('@/components/splash/SplashPreview').SplashPreview
    : null;

  const lockVisible = Boolean(ready && token && user && isLocked);
  const blockUnderlying = visible || preview || lockVisible;

  return (
    <View style={{ flex: 1, backgroundColor: visible ? SPLASH_BACKGROUND : colors.canvas }}
      onLayout={visible ? undefined : hideNative}>
      <View style={{ flex: 1 }} pointerEvents={blockUnderlying ? 'none' : 'auto'}
        accessibilityElementsHidden={blockUnderlying}
        importantForAccessibility={blockUnderlying ? 'no-hide-descendants' : 'auto'}>
        {canNavigate ? (
          <View style={{ flex: 1 }} onLayout={() => setLaidOut(true)}>
            <AppNavigator />
          </View>
        ) : (
          <View style={{ flex: 1, backgroundColor: colors.canvas, justifyContent: 'center', alignItems: 'center', gap: 12 }}>
            <StatusBar style={themeMode === 'dark' ? 'light' : 'dark'} />
            {stalled ? (
              <>
                <Text style={{ color: colors.strong }}>Cashflow is taking longer to start.</Text>
                <Button title="Try again" onPress={retry} />
              </>
            ) : <ActivityIndicator accessibilityLabel="Starting Cashflow" size="large" color={colors.strong} />}
          </View>
        )}
      </View>
      {ready && token && user && !isLocked && !visible && tourActive ? <GuidedTourOverlay /> : null}
      {ready && !isLocked && !visible ? <UpdateNotice /> : null}
      {ready && token && user && isLocked ? (
        <AppLockScreen
          userId={user.id}
          displayName={user.displayName}
          email={user.email}
          biometricsEnabled={biometricsEnabled}
          autoPrompt={!visible}
          colors={colors}
          onUnlock={unlockApp}
          onForgotPinSignOut={() => void forgotPinSignOut()}
        />
      ) : null}
      {visible && (
        <>
          <StatusBar style="light" />
          <BrandSplash ready={laidOut || stalled} onPaint={hideNative} onDone={dismiss} />
        </>
      )}
      {Preview && <Preview onClose={() => setPreview(false)} />}
    </View>
  );
}
