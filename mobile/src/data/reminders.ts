import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { CommitmentItem } from './api';

const CHANNEL = 'upcoming-reminders';
const PREFIX = 'cashflow:reminder:';
const DEFAULT_HOUR = 9;

export interface ReminderPreference {
  enabled: boolean;
  hour: number;
}

export interface ReminderSyncResult {
  scheduledCount: number;
  failedCount: number;
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function preferenceKey(userId: string) {
  return `cashflow_reminder_preference_${userId}`;
}

async function readPreferenceRaw(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writePreferenceRaw(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
      return;
    }
    await SecureStore.setItemAsync(key, value);
  } catch {
    /* Ignore storage write failures cleanly. */
  }
}

export async function getReminderPreference(userId: string): Promise<ReminderPreference> {
  if (!userId) return { enabled: false, hour: DEFAULT_HOUR };
  const raw = await readPreferenceRaw(preferenceKey(userId));
  if (!raw) return { enabled: false, hour: DEFAULT_HOUR };
  try {
    const value = JSON.parse(raw) as ReminderPreference;
    if (typeof value.enabled === 'boolean' && Number.isInteger(value.hour) && value.hour >= 0 && value.hour <= 23) return value;
  } catch { /* Ignore an invalid local preference. */ }
  return { enabled: false, hour: DEFAULT_HOUR };
}

export async function saveReminderPreference(userId: string, value: ReminderPreference) {
  if (!userId) return;
  await writePreferenceRaw(preferenceKey(userId), JSON.stringify(value));
}

async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Money reminders',
      description: 'Private reminders for upcoming items',
      importance: AndroidImportance.HIGH,
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
      sound: 'default',
    });
  } catch {
    /* Channel setup is unsupported in some environments like web/Expo Go remote fallback. */
  }
}

export async function getReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

export async function requestReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  await ensureNotificationChannel();
  try {
    const existing = await Notifications.getPermissionsAsync();
    return existing.granted || (await Notifications.requestPermissionsAsync()).granted;
  } catch {
    return false;
  }
}

function notificationId(userId: string, commitmentId: string) {
  return `${PREFIX}${userId}:${commitmentId}`;
}

function reminderDate(dueDate: string, hour: number): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const date = new Date(y, m - 1, d, hour);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;

  const now = new Date();
  if (date > now) return date;

  // If the item is due today (local calendar day) and 9:00 AM already passed, remind in 5 minutes.
  if (now.getFullYear() === y && now.getMonth() === m - 1 && now.getDate() === d) {
    return new Date(now.getTime() + 5 * 60_000);
  }
  return null;
}

let syncQueue: Promise<ReminderSyncResult> = Promise.resolve({ scheduledCount: 0, failedCount: 0 });

export async function ensureRemindersEnabled(userId: string): Promise<ReminderPreference> {
  const existing = await getReminderPreference(userId);
  if (existing.enabled) {
    await requestReminderPermission().catch(() => false);
    return existing;
  }
  const granted = await requestReminderPermission();
  if (!granted) return existing;
  const next = { enabled: true, hour: existing.hour };
  await saveReminderPreference(userId, next);
  return next;
}

function effectiveDateForReminder(item: CommitmentItem): string {
  const due = (item.dueDate || '').slice(0, 10);
  const snoozed = (item.snoozedUntil || '').slice(0, 10);
  return snoozed && snoozed > due ? snoozed : due;
}

function isDueOrOverdue(dueDate: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate);
  if (!match) return false;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(y, m - 1, d);
  return target <= today;
}

export function syncReminders(
  userId: string,
  items: CommitmentItem[],
  preference: ReminderPreference
): Promise<ReminderSyncResult> {
  const work = async (): Promise<ReminderSyncResult> => {
    if (Platform.OS === 'web') return { scheduledCount: 0, failedCount: 0 };
    await ensureNotificationChannel();
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).filter((r) => r.identifier.startsWith(PREFIX));
    const desired = new Map<string, { date: Date; daily: boolean; kind: CommitmentItem['kind']; title: string; commitmentId: string }>();
    const allowed = preference.enabled && await getReminderPermission();
    if (allowed) {
      for (const item of items) {
        if (item.status !== 'pending') continue;
        const effective = effectiveDateForReminder(item);
        const isOverdueSub = item.kind === 'subscription' && isDueOrOverdue(effective);
        if (isOverdueSub) {
          const dailyDate = new Date();
          dailyDate.setHours(preference.hour, 0, 0, 0);
          desired.set(notificationId(userId, item.id), {
            date: dailyDate,
            daily: true,
            kind: item.kind,
            title: item.title,
            commitmentId: item.id,
          });
          continue;
        }
        const date = reminderDate(effective, preference.hour);
        if (date) desired.set(notificationId(userId, item.id), { date, daily: false, kind: item.kind, title: item.title, commitmentId: item.id });
      }
    }
    let alreadyScheduled = 0;
    for (const request of scheduled) {
      const target = desired.get(request.identifier);
      const when = request.content.data?.dueAt;
      const isDaily = request.content.data?.daily === true;
      const matchKey = target ? (target.daily ? `daily:${preference.hour}` : target.date.toISOString()) : null;
      if (!target || (target.daily ? !isDaily || when !== matchKey : isDaily || when !== matchKey)) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier).catch(() => {});
      } else {
        desired.delete(request.identifier);
        alreadyScheduled += 1;
      }
    }
    let newlyScheduled = 0;
    let failedCount = 0;
    for (const [identifier, target] of desired) {
      const isSub = target.kind === 'subscription';
      const dueAtValue = target.daily ? `daily:${preference.hour}` : target.date.toISOString();
      const content: Notifications.NotificationContentInput = {
        title: isSub ? 'Subscription check-in' : 'Cashflow reminder',
        body: isSub
          ? `${target.title} is due. Tap to confirm if it has been paid.`
          : `${target.title} needs your review.`,
        data: { route: '/upcoming', commitmentId: target.commitmentId, dueAt: dueAtValue, daily: target.daily },
        sound: true,
      };
      try {
        if (target.daily) {
          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: preference.hour,
              minute: 0,
              channelId: CHANNEL,
            },
          });
        } else {
          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: target.date, channelId: CHANNEL },
          });
        }
        newlyScheduled += 1;
      } catch {
        // Android 14+ may deny exact DATE alarms; fall back to an inexact TIME_INTERVAL trigger.
        const seconds = Math.max(60, Math.round((target.date.getTime() - Date.now()) / 1000));
        try {
          await Notifications.scheduleNotificationAsync({
            identifier,
            content,
            trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds, channelId: CHANNEL },
          });
          newlyScheduled += 1;
        } catch {
          failedCount += 1;
        }
      }
    }
    return { scheduledCount: alreadyScheduled + newlyScheduled, failedCount };
  };
  const next = syncQueue.then(work, work);
  syncQueue = next;
  return next;
}

export function clearReminders(): Promise<void> {
  const work = async (): Promise<ReminderSyncResult> => {
    if (Platform.OS === 'web') return { scheduledCount: 0, failedCount: 0 };
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((r) => r.identifier.startsWith(PREFIX))
        .map((r) => Notifications.cancelScheduledNotificationAsync(r.identifier).catch(() => {}))
    );
    return { scheduledCount: 0, failedCount: 0 };
  };
  const next = syncQueue.then(work, work);
  syncQueue = next;
  return next.then(() => undefined);
}

export async function cancelCommitmentReminder(userId: string, commitmentId: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(notificationId(userId, commitmentId)).catch(() => {});
}
