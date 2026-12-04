import {
  AndroidImportance,
  SchedulableTriggerInputTypes,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';

/**
 * The opt-in daily reminder: one local, repeating notification (no push server, no account needed).
 * Best-effort delivery (inexact), so no exact-alarm permission is required. Android re-schedules it
 * after a reboot.
 */

const CHANNEL_ID = 'daily-reminder';
const NOTIFICATION_ID = 'daily-reminder';

async function ensureChannel() {
  await setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Daily reminder',
    description: 'A nudge to play a quick round, at the time you choose in Settings.',
    importance: AndroidImportance.DEFAULT,
  });
}

/** Asks for the Android 13+ notification permission if needed. Returns whether notifications may be shown. */
export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await requestPermissionsAsync()).granted;
}

/** (Re)schedules the reminder for hour:minute every day, replacing any previous one. */
export async function scheduleDailyReminder(hour: number, minute: number) {
  await ensureChannel();
  await cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => undefined);
  await scheduleNotificationAsync({
    identifier: NOTIFICATION_ID,
    content: {
      title: 'Time for a quick round? 🎬',
      body: 'Sixty seconds, six lives, one movie. Can you beat your best streak today?',
    },
    trigger: { type: SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL_ID },
  });
}

export async function cancelDailyReminder() {
  await cancelScheduledNotificationAsync(NOTIFICATION_ID).catch(() => undefined);
}
