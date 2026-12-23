import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const LOCK_KEY_PREFIX = 'cashflow_app_lock_v1_';
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;

export interface AppLockRecord {
  pinSalt: string;
  pinHash: string;
  biometricsEnabled: boolean;
  failedAttempts: number;
  lockoutUntil: number | null;
}

export interface BiometricSupport {
  available: boolean;
  enrolled: boolean;
  label: string;
}

function lockKey(userId: string): string {
  return `${LOCK_KEY_PREFIX}${userId}`;
}

async function readItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  }
  return SecureStore.getItemAsync(key);
}

async function writeItem(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage === 'undefined') return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return;
  }
  if (value === null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashPin(salt: string, pin: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export async function getAppLockRecord(userId: string): Promise<AppLockRecord | null> {
  try {
    const raw = await readItem(lockKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockRecord>;
    if (!parsed.pinSalt || !parsed.pinHash) return null;
    return {
      pinSalt: parsed.pinSalt,
      pinHash: parsed.pinHash,
      biometricsEnabled: Boolean(parsed.biometricsEnabled),
      failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockoutUntil: typeof parsed.lockoutUntil === 'number' ? parsed.lockoutUntil : null,
    };
  } catch {
    return null;
  }
}

export async function setPinLock(userId: string, pin: string, biometricsEnabled: boolean): Promise<AppLockRecord> {
  const saltBytes = Crypto.getRandomBytes(16);
  const pinSalt = bytesToHex(saltBytes);
  const pinHash = await hashPin(pinSalt, pin);
  const record: AppLockRecord = {
    pinSalt,
    pinHash,
    biometricsEnabled,
    failedAttempts: 0,
    lockoutUntil: null,
  };
  await writeItem(lockKey(userId), JSON.stringify(record));
  return record;
}

export async function setBiometricsPreference(userId: string, enabled: boolean): Promise<AppLockRecord | null> {
  const existing = await getAppLockRecord(userId);
  if (!existing) return null;
  const next: AppLockRecord = { ...existing, biometricsEnabled: enabled };
  await writeItem(lockKey(userId), JSON.stringify(next));
  return next;
}

export async function clearAppLock(userId: string): Promise<void> {
  await writeItem(lockKey(userId), null);
}

export async function verifyPinLock(
  userId: string,
  pin: string
): Promise<{ ok: boolean; remainingAttempts: number; lockoutSeconds: number }> {
  const record = await getAppLockRecord(userId);
  if (!record) return { ok: true, remainingAttempts: MAX_ATTEMPTS, lockoutSeconds: 0 };

  const now = Date.now();
  if (record.lockoutUntil && record.lockoutUntil > now) {
    return {
      ok: false,
      remainingAttempts: 0,
      lockoutSeconds: Math.ceil((record.lockoutUntil - now) / 1000),
    };
  }

  const candidateHash = await hashPin(record.pinSalt, pin);
  if (candidateHash === record.pinHash) {
    if (record.failedAttempts > 0 || record.lockoutUntil !== null) {
      await writeItem(
        lockKey(userId),
        JSON.stringify({ ...record, failedAttempts: 0, lockoutUntil: null })
      );
    }
    return { ok: true, remainingAttempts: MAX_ATTEMPTS, lockoutSeconds: 0 };
  }

  const nextAttempts = record.failedAttempts + 1;
  const locked = nextAttempts >= MAX_ATTEMPTS;
  const nextRecord: AppLockRecord = {
    ...record,
    failedAttempts: locked ? 0 : nextAttempts,
    lockoutUntil: locked ? now + LOCKOUT_MS : null,
  };
  await writeItem(lockKey(userId), JSON.stringify(nextRecord));

  return {
    ok: false,
    remainingAttempts: locked ? 0 : MAX_ATTEMPTS - nextAttempts,
    lockoutSeconds: locked ? Math.ceil(LOCKOUT_MS / 1000) : 0,
  };
}

function getLocalAuthModule(): typeof import('expo-local-authentication') | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Safe lazy load when prebuilt dev client lacks native module.
    return require('expo-local-authentication') as typeof import('expo-local-authentication');
  } catch {
    return null;
  }
}

export async function getBiometricSupport(): Promise<BiometricSupport> {
  const mod = getLocalAuthModule();
  if (!mod) return { available: false, enrolled: false, label: 'Biometrics' };
  try {
    const hasHardware = await mod.hasHardwareAsync();
    if (!hasHardware) return { available: false, enrolled: false, label: 'Biometrics' };
    const enrolled = await mod.isEnrolledAsync();
    const types = await mod.supportedAuthenticationTypesAsync();
    const hasFace = types.includes(mod.AuthenticationType.FACIAL_RECOGNITION);
    const hasFinger = types.includes(mod.AuthenticationType.FINGERPRINT);
    const label = hasFace && !hasFinger ? 'Face unlock' : hasFinger ? 'Fingerprint' : 'Biometrics';
    return { available: true, enrolled, label };
  } catch {
    return { available: false, enrolled: false, label: 'Biometrics' };
  }
}

export async function authenticateBiometric(promptMessage = 'Unlock Cashflow'): Promise<boolean> {
  const mod = getLocalAuthModule();
  if (!mod) return false;
  try {
    const res = await mod.authenticateAsync({
      promptMessage,
      cancelLabel: 'Use PIN',
      fallbackLabel: 'Use PIN',
      disableDeviceFallback: true,
    });
    return res.success;
  } catch {
    return false;
  }
}
