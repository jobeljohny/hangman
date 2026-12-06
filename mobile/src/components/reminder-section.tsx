import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Bell, Clock } from 'lucide-react-native';
import { Linking, Switch } from 'react-native';

import { confirmDialog } from '@/components/dialog';
import { SettingsRow, SettingsSection } from '@/components/settings-row';
import { cancelDailyReminder, ensureNotificationPermission, scheduleDailyReminder } from '@/services/reminder';
import { useSettings } from '@/stores/settings';
import { useAppTheme } from '@/theme';

/** Settings → Notifications: opt-in daily reminder at a chosen time. */
export function ReminderSection() {
  const { colors } = useAppTheme();
  const reminder = useSettings((s) => s.reminder);
  const setReminder = useSettings((s) => s.setReminder);

  const time = new Date();
  time.setHours(reminder.hour, reminder.minute, 0, 0);
  const label = time.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  async function toggle(enabled: boolean) {
    if (!enabled) {
      await cancelDailyReminder();
      setReminder({ ...reminder, enabled: false });
      return;
    }
    if (!(await ensureNotificationPermission())) {
      confirmDialog({
        title: 'Notifications are off',
        message: 'Allow notifications for Hangman Online in system settings to get a daily reminder.',
        cancelLabel: 'Not now',
        confirmLabel: 'Open settings',
        onConfirm: () => void Linking.openSettings(),
      });
      return;
    }
    await scheduleDailyReminder(reminder.hour, reminder.minute);
    setReminder({ ...reminder, enabled: true });
  }

  function pickTime() {
    DateTimePickerAndroid.open({
      value: time,
      mode: 'time',
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        const next = { ...reminder, hour: date.getHours(), minute: date.getMinutes() };
        setReminder(next);
        if (next.enabled) void scheduleDailyReminder(next.hour, next.minute);
      },
    });
  }

  return (
    <SettingsSection title="Notifications">
      <SettingsRow icon={Bell} label="Daily reminder">
        <Switch
          accessibilityLabel="Daily reminder"
          value={reminder.enabled}
          onValueChange={(on) => void toggle(on)}
          trackColor={{ false: colors.borderStrong, true: colors.accent }}
          thumbColor={reminder.enabled ? '#ffffff' : colors.textMuted}
        />
      </SettingsRow>
      {reminder.enabled && <SettingsRow icon={Clock} label="Reminder time" value={label} onPress={pickTime} />}
    </SettingsSection>
  );
}
