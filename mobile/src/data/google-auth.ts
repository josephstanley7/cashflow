import Constants, { ExecutionEnvironment } from 'expo-constants';
import { TurboModuleRegistry } from 'react-native';

let configured = false;

export async function getGoogleIdToken(): Promise<string> {
  if (
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    Constants.appOwnership === 'expo' ||
    !TurboModuleRegistry.get('RNGoogleSignin')
  ) {
    throw new Error('google_signin_requires_dev_build');
  }
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  if (!webClientId) throw new Error('google_sign_in_not_configured');

  let GoogleSignin: typeof import('@react-native-google-signin/google-signin').GoogleSignin;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Lazy-loaded so Expo Go does not crash on missing native module.
    ({ GoogleSignin } = require('@react-native-google-signin/google-signin'));
  } catch {
    throw new Error('google_signin_requires_dev_build');
  }

  if (!configured) {
    GoogleSignin.configure({ webClientId, offlineAccess: false });
    configured = true;
  }
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  const idToken = response.data?.idToken;
  if (!idToken) throw new Error('google_id_token_missing');
  return idToken;
}
