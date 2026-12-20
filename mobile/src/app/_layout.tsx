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
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Button, DevSettings, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider, useSession } from '@/data/session';

import { BrandSplash, SPLASH_BACKGROUND } from '@/components/splash/BrandSplash';

void SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ duration: 0, fade: false });
let startupShown = false;

function AppNavigator() {
  const { colors, themeMode, token } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!token) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (response?.notification.request.content.data?.route === '/upcoming') {
        router.push('/upcoming');
        Notifications.clearLastNotificationResponse();
      }
    };
    void Notifications.getLastNotificationResponseAsync().then(open).catch(() => {});
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [router, token]);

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
        <Stack.Screen name="index" />
        <Stack.Screen name="accounts" />
        <Stack.Screen name="upcoming" />
        <Stack.Screen name="activity" />
        <Stack.Screen name="profile" />
        <Stack.Screen name="onboarding" options={{ animation: 'fade_from_bottom' }} />
        <Stack.Screen name="add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="account/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="reconcile/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="import" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="estimate" options={{ animation: 'slide_from_right' }} />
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
  const { ready, colors, themeMode } = useSession();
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

  return (
    <View style={{ flex: 1, backgroundColor: visible ? SPLASH_BACKGROUND : colors.canvas }}
      onLayout={visible ? undefined : hideNative}>
      <View style={{ flex: 1 }} pointerEvents={visible || preview ? 'none' : 'auto'}
        accessibilityElementsHidden={visible || preview}
        importantForAccessibility={visible || preview ? 'no-hide-descendants' : 'auto'}>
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
