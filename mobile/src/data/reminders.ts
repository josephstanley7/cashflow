import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { CommitmentItem } from './api';

const PREFIX = 'cashflow-reminder:';
const CHANNEL = 'cashflow-reminders';
const DEFAULT_HOUR = 9;

export type ReminderPreference = { enabled: boolean; hour: number };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function preferenceKey(userId: string) {
  return `cashflow_reminder_preference_${userId}`;
}

export async function getReminderPreference(userId: string): Promise<ReminderPreference> {
  const raw = await SecureStore.getItemAsync(preferenceKey(userId));
  if (!raw) return { enabled: false, hour: DEFAULT_HOUR };
  try {
    const value = JSON.parse(raw) as ReminderPreference;
    if (typeof value.enabled === 'boolean' && Number.isInteger(value.hour) && value.hour >= 0 && value.hour <= 23) return value;
  } catch { /* Ignore an invalid local preference. */ }
  return { enabled: false, hour: DEFAULT_HOUR };
}

export async function saveReminderPreference(userId: string, value: ReminderPreference) {
  await SecureStore.setItemAsync(preferenceKey(userId), JSON.stringify(value));
}

export async function getReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

export async function requestReminderPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Money reminders',
      description: 'Private reminders for upcoming items',
      importance: AndroidImportance.DEFAULT,
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    });
  }
  const existing = await Notifications.getPermissionsAsync();
  return existing.granted || (await Notifications.requestPermissionsAsync()).granted;
}

function notificationId(userId: string, commitmentId: string) {
  return `${PREFIX}${userId}:${commitmentId}`;
}

function reminderDate(dueDate: string, hour: number): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hour);
  if (date.getFullYear() !== Number(match[1]) || date.getMonth() !== Number(match[2]) - 1 || date.getDate() !== Number(match[3])) return null;
  return date > new Date() ? date : null;
}

let syncQueue = Promise.resolve();

export function syncReminders(userId: string, items: CommitmentItem[], preference: ReminderPreference): Promise<void> {
  const work = async () => {
    if (Platform.OS === 'web') return;
    const scheduled = (await Notifications.getAllScheduledNotificationsAsync()).filter((r) => r.identifier.startsWith(PREFIX));
    const desired = new Map<string, Date>();
    const allowed = preference.enabled && await getReminderPermission();
    if (allowed) {
      for (const item of items) {
        if (item.status !== 'pending') continue;
        const date = reminderDate(item.dueDate, preference.hour);
        if (date) desired.set(notificationId(userId, item.id), date);
      }
    }
    for (const request of scheduled) {
      const target = desired.get(request.identifier);
      const when = request.content.data?.dueAt;
      if (!target || when !== target.toISOString()) {
        await Notifications.cancelScheduledNotificationAsync(request.identifier);
      } else {
        desired.delete(request.identifier);
      }
    }
    for (const [identifier, target] of desired) {
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title: 'Cashflow reminder',
          body: 'An upcoming item needs your review.',
          data: { route: '/upcoming', dueAt: target.toISOString() },
          sound: false,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: target, channelId: CHANNEL },
      });
    }
  };
  syncQueue = syncQueue.then(work, work);
  return syncQueue;
}

export function clearReminders(): Promise<void> {
  const work = async () => {
    if (Platform.OS === 'web') return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled.filter((r) => r.identifier.startsWith(PREFIX)).map((r) => Notifications.cancelScheduledNotificationAsync(r.identifier)));
  };
  syncQueue = syncQueue.then(work, work);
  return syncQueue;
}

export function cancelCommitmentReminder(userId: string, commitmentId: string): Promise<void> {
  const work = async () => {
    if (Platform.OS === 'web') return;
    await Notifications.cancelScheduledNotificationAsync(notificationId(userId, commitmentId));
  };
  syncQueue = syncQueue.then(work, work);
  return syncQueue;
}
