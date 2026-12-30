import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

const HOUR = 21; // 9 PM
let queue = Promise.resolve();

// One alert per evening for 30 days, skipping today once a day is marked.
export function scheduleMissed(markedToday) {
  queue = queue.then(async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('daily', { name: 'Daily reminders', importance: Notifications.AndroidImportance.HIGH });
    }
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
    for (let i = 0; i < 30; i++) {
      const identifier = `missed-${i}`;
      await Notifications.cancelScheduledNotificationAsync(identifier);
      const date = new Date();
      date.setDate(date.getDate() + i);
      date.setHours(HOUR, 0, 0, 0);
      if (!perm.granted || date <= new Date() || (i === 0 && markedToday)) continue;
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: 'Discipline Tracker', body: "You haven't marked today yet.", sound: true },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: 'daily' },
      });
    }
  }).catch(() => {});
}
